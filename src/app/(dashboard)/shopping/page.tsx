import { redirect } from "next/navigation";
import { requireFamilySession } from "@/lib/auth";
import { formatUtcDate, getTodayDateString } from "@/lib/date-utils";
import { prisma } from "@/lib/prisma";
import {
  ShoppingClient,
  type ShoppingListDto,
} from "@/components/shopping/shopping-client";

export const dynamic = "force-dynamic";

export default async function ShoppingPage() {
  let session;
  try {
    session = await requireFamilySession();
  } catch {
    redirect("/login");
  }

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

  return <ShoppingClient initialLists={initialLists} todayStr={getTodayDateString()} />;
}
