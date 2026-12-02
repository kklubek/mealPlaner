import { redirect } from "next/navigation";
import { requireFamilySession } from "@/lib/auth";
import { formatUtcDate, getTodayDateString } from "@/lib/date-utils";
import { prisma } from "@/lib/prisma";
import {
  ShoppingClient,
  type ShoppingListDto,
} from "@/components/shopping/shopping-client";

export const dynamic = "force-dynamic";

const DATE_PARAM_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function pickSingleParam(
  value: string | string[] | undefined,
): string | undefined {
  return typeof value === "string" ? value : undefined;
}

interface ShoppingPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ShoppingPage({ searchParams }: ShoppingPageProps) {
  let session;
  try {
    session = await requireFamilySession();
  } catch {
    redirect("/login");
  }

  const resolvedParams = await searchParams;
  const rawFrom = pickSingleParam(resolvedParams.from);
  const rawTo = pickSingleParam(resolvedParams.to);
  const rawCreate = pickSingleParam(resolvedParams.create);

  const initialFrom =
    rawFrom && DATE_PARAM_REGEX.test(rawFrom) ? rawFrom : undefined;
  const initialTo = rawTo && DATE_PARAM_REGEX.test(rawTo) ? rawTo : undefined;
  const openGeneratorInitially = rawCreate === "1";

  const lists = await prisma.shoppingList.findMany({
    where: { familyId: session.familyId },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      items: {
        orderBy: [{ shoppingCategory: "asc" }, { createdAt: "asc" }],
      },
    },
  });

  const initialLists: ShoppingListDto[] = lists.map((list) => ({
    id: list.id,
    title: list.title,
    dateFrom: list.dateFrom ? formatUtcDate(list.dateFrom) : null,
    dateTo: list.dateTo ? formatUtcDate(list.dateTo) : null,
    createdAt: list.createdAt.toISOString(),
    items: list.items.map((item) => ({
      id: item.id,
      name: item.name,
      amount: item.amount,
      unit: item.unit,
      shoppingCategory: item.shoppingCategory,
      checked: item.checked,
      isManual: item.isManual,
    })),
  }));

  return (
    <ShoppingClient
      initialLists={initialLists}
      todayStr={getTodayDateString()}
      initialFrom={initialFrom}
      initialTo={initialTo}
      openGeneratorInitially={openGeneratorInitially}
    />
  );
}
