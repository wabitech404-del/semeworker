
import "server-only";

import {
  FinancialOperationType,
  LedgerAccountType,
  LedgerEntrySide,
  Prisma,
  PromoRewardBasis,
  RoundStatus,
  UserStatus,
  WalletStatus,
  WalletType,
} from "@/generated/prisma/client";
import { randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";
import {
  generateBingoCard,
  getCardFingerprint,
} from "@/lib/game/card-generator";
import { qualifyPromoInTransaction } from "@/lib/finance/promo-qualification-service";

const MAX_TRANSACTION_ATTEMPTS = 3;
const MAX_DATABASE_IDEMPOTENCY_KEY_LENGTH = 160;

type PurchaseInput = {
  userId: string;
  roundId: string;
  cardNumber: number;
  idempotencyKey: string;
};

function validateInput(input: PurchaseInput) {
  if (
    !Number.isInteger(input.cardNumber) ||
    input.cardNumber < 1
  ) {
    throw new Error("Please select a valid card number.");
  }

  const idempotencyPrefix = `card-purchase:${input.userId}:`;
  const maxClientKeyLength =
    MAX_DATABASE_IDEMPOTENCY_KEY_LENGTH - idempotencyPrefix.length;

  if (
    !input.idempotencyKey.trim() ||
    input.idempotencyKey.length > maxClientKeyLength
  ) {
    throw new Error("A valid idempotency key is required.");
  }
}

function assertPositiveEtb(amount: Prisma.Decimal) {
  if (
    !amount.isFinite() ||
    amount.lte(0) ||
    amount.decimalPlaces() > 2
  ) {
    throw new Error("Invalid ETB amount.");
  }
}

function fingerprintFromJson(value: Prisma.JsonValue): string {
  if (!Array.isArray(value) || value.length !== 5) {
    throw new Error("An existing card has an invalid stored arrangement.");
  }

  const rows = value.map((row) => {
    if (!Array.isArray(row)) {
      throw new Error("An existing card has an invalid stored arrangement.");
    }

    return row.map((cell) => {
      if (typeof cell !== "number") {
        throw new Error("An existing card has invalid numbers.");
      }

      return cell;
    });
  });

  return rows.map((row) => row.join(",")).join("|");
}

function isCardNumberUniqueConflict(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }

  const target = error.meta?.target;

  if (Array.isArray(target)) {
    return target.includes("card_number");
  }

  if (typeof target === "string") {
    return (
      target.includes("card_number") &&
      target.includes("round_id")
    );
  }

  return false;
}

async function purchaseOnce(input: PurchaseInput) {
  return prisma.$transaction(
    async (tx) => {
      const idempotencyKey =
        `card-purchase:${input.userId}:${input.idempotencyKey}`;

      // Return the original purchase if the client retries the same request.
      const existingOperation = await tx.financialOperation.findUnique({
        where: {
          idempotencyKey,
        },
        include: {
          bingoCardFundings: {
            include: {
              card: true,
            },
          },
        },
      });

      if (existingOperation) {
        if (
          existingOperation.type !== FinancialOperationType.CARD_PURCHASE ||
          existingOperation.reference !== input.roundId
        ) {
          throw new Error(
            "This idempotency key was used for another operation.",
          );
        }

        const cards = [
          ...new Map(
            existingOperation.bingoCardFundings.map((funding) => [
              funding.card.id,
              funding.card,
            ]),
          ).values(),
        ];

        if (
          cards.length !== 1 ||
          cards[0].cardNumber !== input.cardNumber
        ) {
          throw new Error(
            "This idempotency key was already used for a different card.",
          );
        }

        return {
          alreadyProcessed: true,
          operationId: existingOperation.id,
          cards,
        };
      }

      const user = await tx.user.findUnique({
        where: {
          id: input.userId,
        },
        select: {
          id: true,
          status: true,
        },
      });

      if (!user || user.status !== UserStatus.ACTIVE) {
        throw new Error("Your account is not eligible to purchase cards.");
      }

      const round = await tx.gameRound.findUnique({
        where: {
          id: input.roundId,
        },
        include: {
          config: true,
          cards: {
            where: {
              userId: input.userId,
            },
            select: {
              cardNumber: true,
            },
          },
        },
      });

      if (!round) {
        throw new Error("Game round not found.");
      }

      if (round.status !== RoundStatus.SALES_OPEN) {
        throw new Error("Card sales are not open for this round.");
      }

      if (!round.salesClosesAt || round.salesClosesAt <= new Date()) {
        throw new Error("Card sales have closed.");
      }

      const maxCardsPerRound = round.config.maxCardsPerRound;

      if (
        !Number.isInteger(maxCardsPerRound) ||
        maxCardsPerRound < 1
      ) {
        throw new Error("The round card limit is not configured correctly.");
      }

      if (input.cardNumber > maxCardsPerRound) {
        throw new Error(
          `Please select a card between 1 and ${maxCardsPerRound}.`,
        );
      }

      // Enforce the player's individual purchase limit.
      const currentPlayerCardCount = round.cards.length;
      const remainingPlayerLimit =
        round.config.maxCardsPerPlayer - currentPlayerCardCount;

      if (remainingPlayerLimit <= 0) {
        throw new Error("You have reached your card limit for this round.");
      }

      // Enforce the total number of cards available in the round.
      const totalRoundCardCount = await tx.bingoCard.count({
        where: {
          roundId: round.id,
        },
      });

      if (totalRoundCardCount >= maxCardsPerRound) {
        throw new Error("All cards for this round have been sold.");
      }

      // Check whether this exact card number has already been purchased.
      const selectedCard = await tx.bingoCard.findFirst({
        where: {
          roundId: round.id,
          cardNumber: input.cardNumber,
        },
        select: {
          id: true,
        },
      });

      if (selectedCard) {
        throw new Error(
          "This card has already been purchased. Please select another card.",
        );
      }

      const cardPrice = new Prisma.Decimal(round.config.cardPrice);

      assertPositiveEtb(cardPrice);

      const totalCost = cardPrice;

      assertPositiveEtb(totalCost);

      const wallets = await tx.wallet.findMany({
        where: {
          userId: input.userId,
          type: {
            in: [WalletType.PLAY, WalletType.MAIN],
          },
        },
      });

      const playWallet = wallets.find(
        (wallet) => wallet.type === WalletType.PLAY,
      );

      const mainWallet = wallets.find(
        (wallet) => wallet.type === WalletType.MAIN,
      );

      if (!playWallet || !mainWallet) {
        throw new Error("Your game wallets are not configured.");
      }

      for (const wallet of [playWallet, mainWallet]) {
        if (
          wallet.status !== WalletStatus.ACTIVE ||
          wallet.currency !== "ETB"
        ) {
          throw new Error("One of your wallets is unavailable.");
        }
      }

      for (const wallet of [playWallet, mainWallet]) {
        if (
          wallet.balance.lt(0) ||
          wallet.reservedAmount.lt(0) ||
          wallet.reservedAmount.gt(wallet.balance)
        ) {
          throw new Error("Wallet balance integrity check failed.");
        }
      }

      const playAvailable = playWallet.balance.minus(
        playWallet.reservedAmount,
      );

      const mainAvailable = mainWallet.balance.minus(
        mainWallet.reservedAmount,
      );

      // PLAY wallet is used first. MAIN wallet covers the remainder.
      const playDebit = Prisma.Decimal.min(
        playAvailable,
        totalCost,
      );

      const mainDebit = totalCost.minus(playDebit);

      if (mainAvailable.lt(mainDebit)) {
        throw new Error("Insufficient wallet balance.");
      }

      // Generate one unique Bingo board for the selected card number.
      const usedFingerprints = new Set<string>();

      const existingCards = await tx.bingoCard.findMany({
        where: {
          roundId: round.id,
        },
        select: {
          numbers: true,
        },
      });

      for (const card of existingCards) {
        usedFingerprints.add(
          fingerprintFromJson(card.numbers),
        );
      }

      let generatedCard:
        | ReturnType<typeof generateBingoCard>
        | undefined;

      for (let attempt = 0; attempt < 100; attempt++) {
        const candidate = generateBingoCard();
        const fingerprint = getCardFingerprint(candidate);

        if (!usedFingerprints.has(fingerprint)) {
          generatedCard = candidate;
          break;
        }
      }

      if (!generatedCard) {
        throw new Error(
          "Unable to generate a unique card. Please retry.",
        );
      }

      // Reserve no additional money here. Card purchases spend available
      // balances, so the wallet balance itself is reduced.
      const walletUpdates = [
        {
          wallet: playWallet,
          debit: playDebit,
        },
        {
          wallet: mainWallet,
          debit: mainDebit,
        },
      ].filter((item) => item.debit.gt(0));

      for (const item of walletUpdates) {
        const result = await tx.wallet.updateMany({
          where: {
            id: item.wallet.id,
            status: WalletStatus.ACTIVE,
            balance: item.wallet.balance,
            reservedAmount: item.wallet.reservedAmount,
          },
          data: {
            balance: {
              decrement: item.debit,
            },
          },
        });

        if (result.count !== 1) {
          throw new Error(
            "Wallet changed during purchase. Please retry.",
          );
        }
      }

      const operation = await tx.financialOperation.create({
        data: {
          type: FinancialOperationType.CARD_PURCHASE,
          idempotencyKey,
          reference: round.id,
          description: `Purchase of bingo card #${input.cardNumber}`,
        },
      });

      const walletAccountCodes = {
        PLAY: "PLAYER_PLAY_WALLET",
        MAIN: "PLAYER_MAIN_WALLET",
      } as const;

      const accountCodes = [
        ...(playDebit.gt(0)
          ? [walletAccountCodes.PLAY]
          : []),
        ...(mainDebit.gt(0)
          ? [walletAccountCodes.MAIN]
          : []),
        "CARD_SALES_REVENUE",
      ];

      const accounts = await tx.ledgerAccount.findMany({
        where: {
          code: {
            in: accountCodes,
          },
          isActive: true,
          currency: "ETB",
        },
      });

      const accountByCode = new Map(
        accounts.map((account) => [
          account.code,
          account,
        ]),
      );

      const expectedAccountTypes: Record<
        string,
        LedgerAccountType
      > = {
        PLAYER_PLAY_WALLET: LedgerAccountType.LIABILITY,
        PLAYER_MAIN_WALLET: LedgerAccountType.LIABILITY,
        CARD_SALES_REVENUE: LedgerAccountType.REVENUE,
      };

      for (const code of accountCodes) {
        const account = accountByCode.get(code);

        if (!account) {
          throw new Error(
            `Missing or inactive ledger account: ${code}`,
          );
        }

        const expectedType = expectedAccountTypes[code];

        if (!expectedType || account.type !== expectedType) {
          throw new Error(
            `Ledger account ${code} has an incorrect accounting type.`,
          );
        }
      }

      const ledgerLines: Prisma.LedgerEntryCreateManyInput[] = [];

      if (playDebit.gt(0)) {
        ledgerLines.push({
          operationId: operation.id,
          accountId:
            accountByCode.get("PLAYER_PLAY_WALLET")!.id,
          side: LedgerEntrySide.DEBIT,
          amount: playDebit,
          currency: "ETB",
          memo: "PLAY wallet card purchase",
        });
      }

      if (mainDebit.gt(0)) {
        ledgerLines.push({
          operationId: operation.id,
          accountId:
            accountByCode.get("PLAYER_MAIN_WALLET")!.id,
          side: LedgerEntrySide.DEBIT,
          amount: mainDebit,
          currency: "ETB",
          memo: "MAIN wallet card purchase",
        });
      }

      ledgerLines.push({
        operationId: operation.id,
        accountId:
          accountByCode.get("CARD_SALES_REVENUE")!.id,
        side: LedgerEntrySide.CREDIT,
        amount: totalCost,
        currency: "ETB",
        memo: "Bingo card sales revenue",
      });

      const debitTotal = playDebit.plus(mainDebit);

      if (!debitTotal.equals(totalCost)) {
        throw new Error("Purchase accounting does not balance.");
      }

      await tx.ledgerEntry.createMany({
        data: ledgerLines,
      });

      if (playDebit.gt(0)) {
        await tx.walletTransaction.create({
          data: {
            walletId: playWallet.id,
            operationId: operation.id,
            type: FinancialOperationType.CARD_PURCHASE,
            amount: playDebit,
            balanceBefore: playWallet.balance,
            balanceAfter: playWallet.balance.minus(playDebit),
            description: `Purchase of card #${input.cardNumber}`,
            reference: round.id,
          },
        });
      }

      if (mainDebit.gt(0)) {
        await tx.walletTransaction.create({
          data: {
            walletId: mainWallet.id,
            operationId: operation.id,
            type: FinancialOperationType.CARD_PURCHASE,
            amount: mainDebit,
            balanceBefore: mainWallet.balance,
            balanceAfter: mainWallet.balance.minus(mainDebit),
            description: `Purchase of card #${input.cardNumber}`,
            reference: round.id,
          },
        });
      }

      const card = await tx.bingoCard.create({
        data: {
          roundId: round.id,
          userId: input.userId,
          cardNumber: input.cardNumber,
          numbers: generatedCard,
          generationSeed: randomBytes(32).toString("hex"),
          purchasePrice: cardPrice,
        },
      });

      // Preserve the existing per-card funding allocation.
      let remainingPlayFunding = playDebit;

      const playForCard = Prisma.Decimal.min(
        remainingPlayFunding,
        cardPrice,
      );

      const mainForCard = cardPrice.minus(playForCard);

      if (playForCard.gt(0)) {
        await tx.cardFunding.create({
          data: {
            cardId: card.id,
            operationId: operation.id,
            walletType: WalletType.PLAY,
            amount: playForCard,
          },
        });

        remainingPlayFunding =
          remainingPlayFunding.minus(playForCard);
      }

      if (mainForCard.gt(0)) {
        await tx.cardFunding.create({
          data: {
            cardId: card.id,
            operationId: operation.id,
            walletType: WalletType.MAIN,
            amount: mainForCard,
          },
        });
      }

      if (!remainingPlayFunding.equals(0)) {
        throw new Error(
          "Card funding allocation is inconsistent.",
        );
      }

      await tx.auditLog.create({
        data: {
          action: "BINGO_CARDS_PURCHASED",
          entityType: "GAME_ROUND",
          entityId: round.id,
          severity: "INFO",
          details: {
            userId: input.userId,
            quantity: 1,
            cardNumber: input.cardNumber,
            cardPrice: cardPrice.toFixed(2),
            totalCost: totalCost.toFixed(2),
            playDebit: playDebit.toFixed(2),
            mainDebit: mainDebit.toFixed(2),
            operationId: operation.id,
          },
        },
      });

      return {
        alreadyProcessed: false,
        operationId: operation.id,
        cards: [card],
      };
    },
    {
      isolationLevel:
        Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}

export async function purchaseCards(input: PurchaseInput) {
  validateInput(input);

  for (
    let attempt = 1;
    attempt <= MAX_TRANSACTION_ATTEMPTS;
    attempt++
  ) {
    try {
      const purchase = await purchaseOnce(input);

      let promoRewardProcessing:
        | "NOT_APPLICABLE"
        | "REWARDED"
        | "PENDING" = "NOT_APPLICABLE";

      // Every purchase has one CARD_PURCHASE operation,
      // even when payment is split between PLAY and MAIN wallets.
      const qualifyingAmount = purchase.cards.reduce(
        (total, card) =>
          total.plus(card.purchasePrice),
        new Prisma.Decimal(0),
      );

      try {
        const promoResult = await prisma.$transaction(
          async (tx) =>
            qualifyPromoInTransaction(tx, {
              userId: input.userId,
              basis: PromoRewardBasis.CARD_PURCHASE,
              qualifyingOperationId: purchase.operationId,
              qualifyingAmount,
            }),
          {
            isolationLevel:
              Prisma.TransactionIsolationLevel.Serializable,
          },
        );

        promoRewardProcessing =
          promoResult.status === "REWARDED"
            ? "REWARDED"
            : "PENDING";
      } catch (promoError) {
        // The card purchase is already committed.
        // A promo failure must not reverse the purchase;
        // it can be retried separately.
        promoRewardProcessing = "PENDING";

        console.error(
          `Promo reward processing failed for card purchase ${purchase.operationId}:`,
          promoError,
        );
      }

      return {
        ...purchase,
        promoRewardProcessing,
      };
    } catch (error) {
      if (isCardNumberUniqueConflict(error)) {
        throw new Error(
          "This card has already been purchased. Please select another card.",
        );
      }

      const isSerializationConflict =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2034";

      if (
        !isSerializationConflict ||
        attempt === MAX_TRANSACTION_ATTEMPTS
      ) {
        throw error;
      }
    }
  }

  throw new Error("Unable to complete card purchase.");
}
