
import "server-only";

import {
  DepositStatus,
  IncomingPaymentStatus,
  PaymentMethod,
  Prisma,
} from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { approveDeposit } from "./deposit-service";

type MatchResult = {
  incomingPaymentId: string;
  depositId: string | null;
  status: IncomingPaymentStatus;
  verificationMode: "MANUAL" | "AUTOMATIC" | null;
  approval:
    | "NOT_APPLICABLE"
    | "APPROVED"
    | "PENDING";
  reason?: string;
};

function getSmsFormat(rawPayload: Prisma.JsonValue): string | null {
  if (
    !rawPayload ||
    typeof rawPayload !== "object" ||
    Array.isArray(rawPayload)
  ) {
    return null;
  }

  const format = rawPayload.format;

  return typeof format === "string" ? format : null;
}

function normalizePhone(value: string): string {
  let digits = value.replace(/\D/g, "");

  if (digits.startsWith("251")) {
    digits = digits.slice(3);
  }

  if (digits.length === 9) {
    digits = `0${digits}`;
  }

  return digits;
}

/**
 * Compare a player's submitted phone number with the SMS sender.
 * Supports full numbers and masked numbers.
 */
function senderPhoneMatches(
  submittedPhone: string,
  smsPhone: string,
): boolean {
  const submitted = normalizePhone(submittedPhone);

  if (!submitted || submitted.length !== 10) {
    return false;
  }

  const starIndex = smsPhone.indexOf("*");

  // Full, unmasked number.
  if (starIndex === -1) {
    return normalizePhone(smsPhone) === submitted;
  }

  const visiblePrefix = smsPhone.slice(0, starIndex);
  const visibleSuffix = smsPhone
    .slice(smsPhone.lastIndexOf("*") + 1)
    .replace(/\D/g, "");

  const prefix = normalizePhone(visiblePrefix);

  if (prefix && !submitted.startsWith(prefix)) {
    return false;
  }

  if (visibleSuffix && !submitted.endsWith(visibleSuffix)) {
    return false;
  }

  return Boolean(prefix || visibleSuffix);
}

/**
 * Match an incoming provider SMS against one pending player deposit.
 *
 * This function never credits a wallet directly. If automatic
 * verification is enabled, it delegates approval to approveDeposit,
 * which uses the existing double-entry financial posting service.
 */
export async function matchIncomingPayment(
  incomingPaymentId: string,
): Promise<MatchResult> {
  const match = await prisma.$transaction(
    async (tx) => {
      const incoming = await tx.incomingPayment.findUnique({
        where: { id: incomingPaymentId },
        include: {
          deposit: {
          select: {
            id: true,
            status: true,
            incomingPaymentId: true,
            financialOperationId: true,
          },
        },
        },
      });

      if (!incoming) {
        throw new Error("Incoming payment not found.");
      }

      if (incoming.status === IncomingPaymentStatus.PROCESSED) {
  return {
    incomingPaymentId,
    depositId: incoming.deposit?.id ?? null,
    status: IncomingPaymentStatus.PROCESSED,
    verificationMode: null,
    reason: "Payment has already been processed.",
  };
}

// Allow safe retry when matching succeeded but automatic approval failed.
if (incoming.status === IncomingPaymentStatus.MATCHED) {
  const paymentAccount = await tx.paymentAccountConfig.findUnique({
    where: {
      method: incoming.method,
    },
  });

  const linkedDeposit = incoming.deposit;
  const format = getSmsFormat(incoming.rawPayload);

  const eligibleFormat =
    format === "TELEBIRR_RECEIVED" ||
    format === "CBE_BIRR_RECEIVED";

  const validLinkedDeposit =
    linkedDeposit !== null &&
    linkedDeposit.incomingPaymentId === incoming.id &&
    linkedDeposit.status === DepositStatus.PENDING &&
    linkedDeposit.financialOperationId === null;

  if (
    !validLinkedDeposit ||
    !paymentAccount ||
    !paymentAccount.isEnabled ||
    paymentAccount.verificationMode !== "AUTOMATIC" ||
    !eligibleFormat ||
    incoming.receiverAccount !== paymentAccount.accountNumber
  ) {
    return {
      incomingPaymentId,
      depositId: linkedDeposit?.id ?? null,
      status: IncomingPaymentStatus.MATCHED,
      verificationMode: paymentAccount?.verificationMode ?? null,
      reason: "Matched payment is not eligible for automatic approval retry.",
    };
  }

  return {
    incomingPaymentId,
    depositId: linkedDeposit.id,
    status: IncomingPaymentStatus.MATCHED,
    verificationMode: "AUTOMATIC" as const,
    reason: "Retrying automatic approval for the matched deposit.",
  };
}

// Only new, unmatched notifications can be matched.
if (incoming.status !== IncomingPaymentStatus.UNMATCHED) {
  return {
    incomingPaymentId,
    depositId: incoming.deposit?.id ?? null,
    status: incoming.status,
    verificationMode: null,
    reason: "Incoming payment is not available for matching.",
  };
}

      const paymentAccount = await tx.paymentAccountConfig.findUnique({
        where: {
          method: incoming.method,
        },
      });

      if (!paymentAccount || !paymentAccount.isEnabled) {
        return {
          incomingPaymentId,
          depositId: incoming.deposit?.id ?? null,
          status: incoming.status,
          verificationMode: null,
          reason: "Payment method is disabled.",
        };
      }

      const format = getSmsFormat(incoming.rawPayload);

      // CBE Bank does not provide a real transaction ID in this SMS
      // format. Its providerTransactionId is only a message hash.
      // It must be reconciled manually and never auto-approved.
      if (format === "CBE_BANK_RECEIVED") {
        await tx.incomingPayment.updateMany({
          where: {
            id: incoming.id,
            status: IncomingPaymentStatus.UNMATCHED,
          },
          data: {
            status: IncomingPaymentStatus.AMBIGUOUS,
          },
        });

        return {
          incomingPaymentId,
          depositId: null,
          status: IncomingPaymentStatus.AMBIGUOUS,
          verificationMode: "MANUAL" as const,
          reason:
            "CBE Bank SMS does not contain a real provider transaction ID. Manual reconciliation is required.",
        };
      }

      // Only formats containing a genuine provider transaction ID
      // are eligible for matching.
      if (
        format !== "TELEBIRR_RECEIVED" &&
        format !== "CBE_BIRR_RECEIVED"
      ) {
        await tx.incomingPayment.updateMany({
          where: {
            id: incoming.id,
            status: IncomingPaymentStatus.UNMATCHED,
          },
          data: {
            status: IncomingPaymentStatus.AMBIGUOUS,
          },
        });

        return {
          incomingPaymentId,
          depositId: null,
          status: IncomingPaymentStatus.AMBIGUOUS,
          verificationMode: "MANUAL" as const,
          reason: "Unsupported payment SMS format.",
        };
      }

      // The receiving account must still agree with the currently
      // configured account for this payment method.
      if (incoming.receiverAccount !== paymentAccount.accountNumber) {
        await tx.incomingPayment.updateMany({
          where: {
            id: incoming.id,
            status: IncomingPaymentStatus.UNMATCHED,
          },
          data: {
            status: IncomingPaymentStatus.AMBIGUOUS,
          },
        });

        return {
          incomingPaymentId,
          depositId: null,
          status: IncomingPaymentStatus.AMBIGUOUS,
          verificationMode: "MANUAL" as const,
          reason: "Receiving account does not match the configured account.",
        };
      }

      const deposit = await tx.deposit.findFirst({
        where: {
          method: incoming.method,
          transactionRef: incoming.providerTransactionId,
        },
      });

      if (!deposit) {
        // Keep it UNMATCHED. The player may submit the deposit request
        // shortly after the SMS arrives.
        return {
          incomingPaymentId,
          depositId: null,
          status: IncomingPaymentStatus.UNMATCHED,
          verificationMode: paymentAccount.verificationMode,
          reason: "No deposit request has this transaction reference.",
        };
      }

      if (deposit.status !== DepositStatus.PENDING) {
        await tx.incomingPayment.updateMany({
          where: {
            id: incoming.id,
            status: IncomingPaymentStatus.UNMATCHED,
          },
          data: {
            status: IncomingPaymentStatus.AMBIGUOUS,
          },
        });

        return {
          incomingPaymentId,
          depositId: deposit.id,
          status: IncomingPaymentStatus.AMBIGUOUS,
          verificationMode: paymentAccount.verificationMode,
          reason: "The matching deposit is no longer pending.",
        };
      }

      if (deposit.incomingPaymentId) {
        await tx.incomingPayment.updateMany({
          where: {
            id: incoming.id,
            status: IncomingPaymentStatus.UNMATCHED,
          },
          data: {
            status: IncomingPaymentStatus.AMBIGUOUS,
          },
        });

        return {
          incomingPaymentId,
          depositId: deposit.id,
          status: IncomingPaymentStatus.AMBIGUOUS,
          verificationMode: paymentAccount.verificationMode,
          reason: "The deposit is already linked to another incoming payment.",
        };
      }

      if (!deposit.amount.equals(incoming.amount)) {
        await tx.incomingPayment.updateMany({
          where: {
            id: incoming.id,
            status: IncomingPaymentStatus.UNMATCHED,
          },
          data: {
            status: IncomingPaymentStatus.AMBIGUOUS,
          },
        });

        return {
          incomingPaymentId,
          depositId: deposit.id,
          status: IncomingPaymentStatus.AMBIGUOUS,
          verificationMode: paymentAccount.verificationMode,
          reason: "Payment amount does not match the deposit amount.",
        };
      }

      // Telebirr provides a sender phone number. If the player also
      // supplied one, compare it with the SMS number.
      // CBE Birr provides a sender account instead, so no phone
      // comparison is possible for that format.
      if (
        format === "TELEBIRR_RECEIVED" &&
        deposit.senderPhone &&
        incoming.senderPhone &&
        !senderPhoneMatches(deposit.senderPhone, incoming.senderPhone)
      ) {
        await tx.incomingPayment.updateMany({
          where: {
            id: incoming.id,
            status: IncomingPaymentStatus.UNMATCHED,
          },
          data: {
            status: IncomingPaymentStatus.AMBIGUOUS,
          },
        });

        return {
          incomingPaymentId,
          depositId: deposit.id,
          status: IncomingPaymentStatus.AMBIGUOUS,
          verificationMode: paymentAccount.verificationMode,
          reason: "Sender phone does not match the submitted deposit details.",
        };
      }

      // Link both records atomically. The unique incomingPaymentId
      // constraint prevents one payment from being linked to multiple
      // deposits.
      const linkedDeposit = await tx.deposit.updateMany({
        where: {
          id: deposit.id,
          status: DepositStatus.PENDING,
          incomingPaymentId: null,
          financialOperationId: null,
        },
        data: {
          incomingPaymentId: incoming.id,
        },
      });

      if (linkedDeposit.count !== 1) {
        throw new Error("Deposit changed while matching the payment.");
      }

      const linkedPayment = await tx.incomingPayment.updateMany({
        where: {
          id: incoming.id,
          status: IncomingPaymentStatus.UNMATCHED,
        },
        data: {
          status: IncomingPaymentStatus.MATCHED,
        },
      });

      if (linkedPayment.count !== 1) {
        throw new Error("Incoming payment changed while matching.");
      }

      return {
        incomingPaymentId,
        depositId: deposit.id,
        status: IncomingPaymentStatus.MATCHED,
        verificationMode: paymentAccount.verificationMode,
        reason: undefined,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );

  if (
    match.status !== IncomingPaymentStatus.MATCHED ||
    !match.depositId ||
    match.verificationMode !== "AUTOMATIC"
  ) {
    return {
      ...match,
      approval: "NOT_APPLICABLE",
    };
  }

  // CBE Bank is excluded above. Only genuine Telebirr and CBE Birr
  // transaction IDs can reach this automatic approval step.
  try {
    await approveDeposit({
      depositId: match.depositId,
      adminId: null,
      source: "AUTOMATIC",
    });

    return {
      ...match,
      status: IncomingPaymentStatus.PROCESSED,
      approval: "APPROVED",
    };
} catch (error) {
  console.error(
    `Automatic deposit approval failed for ${match.depositId}:`,
    error,
  );

  // Recheck the database in case another request completed approval.
  const latestDeposit = await prisma.deposit.findUnique({
    where: {
      id: match.depositId,
    },
    select: {
      status: true,
      financialOperationId: true,
    },
  });

  if (
    latestDeposit?.status === DepositStatus.APPROVED &&
    latestDeposit.financialOperationId
  ) {
    return {
      ...match,
      status: IncomingPaymentStatus.PROCESSED,
      approval: "APPROVED",
      reason: "Deposit was approved successfully.",
    };
  }

  return {
    ...match,
    status: IncomingPaymentStatus.MATCHED,
    approval: "PENDING",
    reason:
      "Payment matched, but automatic approval failed. Manual review or a later retry is required.",
  };
}
}
