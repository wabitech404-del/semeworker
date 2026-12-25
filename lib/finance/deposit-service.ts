import "server-only";

import {
  DepositStatus,
  FinancialOperationType,
  IncomingPaymentStatus,
  PaymentMethod,
  Prisma,
  PromoRewardBasis,
  UserStatus,
} from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit/audit-log";
import { decryptDepositSms } from "./deposit-sms-encryption";

import { prisma } from "@/lib/prisma";
import { postWalletOperationInTransaction } from "./financial-posting";
import {
  qualifyReferralForFirstApprovedDepositInTransaction,
  processQualifiedReferralRewards,
} from "./referral-service";
import { qualifyPromoInTransaction } from "./promo-qualification-service";

const MIN_DEPOSIT = new Prisma.Decimal(
  process.env.MIN_DEPOSIT_ETB ?? "10",
);

function validateAmount(amount: Prisma.Decimal) {
  if (!amount.isFinite() || amount.lte(0)) {
    throw new Error("Enter a valid deposit amount.");
  }

  if (amount.decimalPlaces() > 2) {
    throw new Error("ETB amounts cannot have more than two decimal places.");
  }

  if (amount.lt(MIN_DEPOSIT)) {
    throw new Error(`Minimum deposit is ${MIN_DEPOSIT.toFixed(2)} ETB.`);
  }
}

export async function createDepositRequest(input: {
  userId: string;
  method: PaymentMethod;
  amount: string;
  transactionRef: string | null;          // ← also nullable now
  transactionMessageEncrypted: string | null;
  senderPhone?: string;
  receiptPath?: string;
}) {
  const amount = new Prisma.Decimal(input.amount);
  validateAmount(amount);

  const transactionRef = input.transactionRef?.trim() || null;

  if (!transactionRef || transactionRef.length > 120) {
    throw new Error("A valid payment transaction reference is required.");
  }

    if (
    !input.transactionMessageEncrypted ||
    input.transactionMessageEncrypted.length > 12_000
  ) {
    throw new Error("A valid encrypted payment message is required.");
  }

  if (input.senderPhone && input.senderPhone.length > 30) {
    throw new Error("Sender phone number is too long.");
  }

  if (input.receiptPath && input.receiptPath.length > 500) {
    throw new Error("Receipt path is too long.");
  }

  return prisma.$transaction(
    async (tx) => {
      const user = await tx.user.findUnique({
        where: {
          id: input.userId,
        },
        select: {
          id: true,
          status: true,
        },
      });

      if (
        !user ||
        (user.status !== UserStatus.ACTIVE &&
          user.status !== UserStatus.RESTRICTED)
      ) {
        throw new Error("Your account is not eligible to submit deposits.");
      }

      const config = await tx.paymentAccountConfig.findUnique({
        where: {
          method: input.method,
        },
      });

      if (!config || !config.isEnabled) {
        throw new Error("This deposit method is currently unavailable.");
      }

      return tx.deposit.create({
        data: {
          userId: input.userId,
          method: input.method,
          amount,
          transactionRef,
          senderPhone: input.senderPhone?.trim() || null,
          receiptPath: input.receiptPath || null,
          transactionMessageEncrypted: input.transactionMessageEncrypted,
          status: DepositStatus.PENDING,
        },
        select: {
          id: true,
          method: true,
          amount: true,
          transactionRef: true,
          status: true,
          submittedAt: true,
         
        },
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}

export async function getPlayerDeposits(userId: string) {
  return prisma.deposit.findMany({
    where: {
      userId,
    },
    orderBy: {
      submittedAt: "desc",
    },
    select: {
      id: true,
      method: true,
      amount: true,
      transactionRef: true,
      status: true,
      rejectionReason: true,
      submittedAt: true,
      reviewedAt: true,
    },
  });
}

export async function approveDeposit(input: {
  depositId: string;
  adminId: string | null;
  source?: "ADMIN" | "AUTOMATIC";
}) {
  const approvalSource =
    input.source ?? (input.adminId ? "ADMIN" : "AUTOMATIC");
  const approval = await prisma.$transaction(
    async (tx) => {
      const deposit = await tx.deposit.findUnique({
        where: {
          id: input.depositId,
        },
      });

      if (!deposit) {
        throw new Error("Deposit not found.");
      }

      if (deposit.status !== DepositStatus.PENDING) {
        throw new Error("Only pending deposits can be approved.");
      }

      if (deposit.financialOperationId) {
        throw new Error("This deposit has already been credited.");
      }

      const wallet = await tx.wallet.findUnique({
        where: {
          userId_type: {
            userId: deposit.userId,
            type: "PLAY",
          },
        },
      });

      if (!wallet) {
        throw new Error("Player PLAY wallet was not found.");
      }

      const counterAccount =
        deposit.method === PaymentMethod.TELEBIRR
          ? "TELEBIRR_CASH"
          : "CBE_CASH";

      const operation = await postWalletOperationInTransaction(tx, {
        type: FinancialOperationType.DEPOSIT,
        idempotencyKey: `deposit:${deposit.id}`,
        description: `Approved ${deposit.method} deposit`,
        reference: deposit.transactionRef,
        walletId: wallet.id,
        direction: "CREDIT",
        amount: deposit.amount,
        counterAccount,
      });

      const updated = await tx.deposit.updateMany({
        where: {
          id: deposit.id,
          status: DepositStatus.PENDING,
          financialOperationId: null,
        },
        data: {
          status: DepositStatus.APPROVED,
          reviewedByAdminId: input.adminId,
          reviewedAt: new Date(),
          financialOperationId: operation.id,
          rejectionReason: null,
        },
      });

      if (updated.count !== 1) {
        throw new Error("Deposit was changed by another request.");
      }

      if (deposit.incomingPaymentId) {
        const incoming = await tx.incomingPayment.updateMany({
          where: {
            id: deposit.incomingPaymentId,
            status: {
              in: [
                IncomingPaymentStatus.MATCHED,
                IncomingPaymentStatus.UNMATCHED,
              ],
            },
          },
          data: {
            status: IncomingPaymentStatus.PROCESSED,
          },
        });

        if (incoming.count !== 1) {
          throw new Error("Incoming payment is no longer available.");
        }
      }

      // Qualify the referral only after this deposit is APPROVED.
      // This helper checks that it is the player's first approved deposit.
      const referralId =
        await qualifyReferralForFirstApprovedDepositInTransaction(tx, {
          referredUserId: deposit.userId,
          depositAmount: deposit.amount,
        });

      // Count approved deposits after this deposit has been approved.
      // Therefore, a count of 1 means this is the player's first
      // approved deposit.
      const approvedDepositCount = await tx.deposit.count({
        where: {
          userId: deposit.userId,
          status: DepositStatus.APPROVED,
        },
      });

      const isFirstApprovedDeposit = approvedDepositCount === 1;

    await writeAuditLog(
  {
    adminId: input.adminId,
    action:
      approvalSource === "AUTOMATIC"
        ? "DEPOSIT_AUTO_APPROVED"
        : "DEPOSIT_APPROVED",
    entityType: "DEPOSIT",
    entityId: deposit.id,
    details: {
      amount: deposit.amount.toFixed(2),
      method: deposit.method,
      operationId: operation.id,
      approvalSource,
      referralQualified: referralId !== null,
      referralId,
      isFirstApprovedDeposit,
    },
  },
  tx,
);

      return {
        depositId: deposit.id,
        operationId: operation.id,
        status: DepositStatus.APPROVED,
        referralId,

        // Required for promo qualification processing.
        userId: deposit.userId,
        amount: deposit.amount,
        isFirstApprovedDeposit ,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );

  // Referral rewards use a separate transaction.
  // A reward-processing failure must never undo an already approved
  // and credited deposit.
  let referralRewardProcessing:
    | "NOT_APPLICABLE"
    | "DEFERRED"
    | "PAID"
    | "PENDING" = "NOT_APPLICABLE";

  if (approval.referralId) {
    try {
      const result = await processQualifiedReferralRewards(
        approval.referralId,
        input.adminId,
      );

      if (result.deferred) {
        referralRewardProcessing = "DEFERRED";
      } else if (result.paidCount > 0) {
        referralRewardProcessing = "PAID";
      } else {
        // The referral remains QUALIFIED if no reward beneficiary
        // is currently enabled. It can be processed later.
        referralRewardProcessing = "PENDING";
      }
    } catch (error) {
      referralRewardProcessing = "PENDING";

      console.error(
        `Referral reward processing failed for ${approval.referralId}:`,
        error,
      );
    }
  }

  // Promo rewards use a separate transaction.
  //
  // IMPORTANT:
  // This is intentionally outside the deposit approval transaction.
  // If promo processing fails, the already-approved deposit remains
  // approved and credited.
  let promoRewardProcessing:
    | "NOT_APPLICABLE"
    | "REWARDED"
    | "PENDING" = "NOT_APPLICABLE";

  if (approval.isFirstApprovedDeposit) {
    try {
      const promoResult = await prisma.$transaction(
        async (tx) =>
          qualifyPromoInTransaction(tx, {
            userId: approval.userId,
            basis: PromoRewardBasis.FIRST_APPROVED_DEPOSIT,
            qualifyingOperationId: approval.operationId,
            qualifyingAmount: approval.amount,
            isFirstApprovedDeposit: true,
          }),
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );

      promoRewardProcessing =
        promoResult.status === "REWARDED" ? "REWARDED" : "PENDING";
    } catch (error) {
      promoRewardProcessing = "PENDING";

      console.error(
        `Promo reward processing failed for deposit ${approval.depositId}:`,
        error,
      );
    }
  }

  return {
    depositId: approval.depositId,
    operationId: approval.operationId,
    status: approval.status,
    referralRewardProcessing,
    promoRewardProcessing,
  };
}

export async function rejectDeposit(input: {
  depositId: string;
  adminId: string;
  reason: string;
}) {
  const reason = input.reason.trim();

  if (!reason || reason.length > 500) {
    throw new Error(
      "A rejection reason is required (maximum 500 characters).",
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.deposit.updateMany({
      where: {
        id: input.depositId,
        status: DepositStatus.PENDING,
        financialOperationId: null,
      },
      data: {
        status: DepositStatus.REJECTED,
        rejectionReason: reason,
        reviewedByAdminId: input.adminId,
        reviewedAt: new Date(),
      },
    });

    if (updated.count !== 1) {
      throw new Error("Pending deposit not found or already reviewed.");
    }

 await writeAuditLog(
  {
    adminId: input.adminId,
    action: "DEPOSIT_REJECTED",
    entityType: "DEPOSIT",
    entityId: input.depositId,
    severity: "WARNING",
    details: {
      reason,
    },
  },
  tx,
);

    return {
      depositId: input.depositId,
      status: DepositStatus.REJECTED,
    };
  });
}

export async function getAdminDeposits(status?: DepositStatus) {
  const deposits = await prisma.deposit.findMany({
    where: status ? { status } : undefined,
    orderBy: { submittedAt: "asc" },
    take: 100,
    include: {
      user: {
        select: {
          id: true,
          telegramUserId: true,
          telegramUsername: true,
          firstName: true,
          lastName: true,
          phoneNumber: true,
        },
      },
      incomingPayment: {
        select: {
          id: true,
          method: true,
          providerTransactionId: true,
          senderPhone: true,
          senderName: true,
          receiverAccount: true,
          amount: true,
          currency: true,
          transactionAt: true,
          status: true,
          rawPayload: true,
          importedAt: true,
        },
      },
    },
  });

  return deposits.map((deposit) => {
    const {
      transactionMessageEncrypted,
      ...safeDeposit
    } = deposit;

    let playerSubmittedSms: string | null = null;
    let playerSmsDecryptionError = false;

    if (transactionMessageEncrypted) {
      try {
        playerSubmittedSms = decryptDepositSms(
          transactionMessageEncrypted,
        );
      } catch {
        playerSmsDecryptionError = true;

        console.error(
          `Unable to decrypt player-submitted SMS for deposit ${deposit.id}.`,
        );
      }
    }

    return {
      ...safeDeposit,
      playerSubmittedSms,
      playerSmsDecryptionError,
    };
  });
}