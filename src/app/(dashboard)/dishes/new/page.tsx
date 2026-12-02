import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DishFormClient } from "@/components/dishes/dish-form-client";

export default function NewDishPage() {
  return (
    <div className="space-y-4">
      <Link href="/dishes">
        <Button variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Wróć do bazy potraw
        </Button>
      </Link>
      <DishFormClient mode="create" />
    </div>
  );
}
