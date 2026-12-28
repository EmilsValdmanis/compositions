import { cn } from "#/lib/utils";
import { Item, ItemContent, ItemDescription, ItemTitle } from "#/components/ui/item";

export function DetailItem({
  label,
  value,
  className,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <Item variant="muted" size="sm" className={cn("min-w-0", className)}>
      <ItemContent className="min-w-0">
        <ItemDescription>{label}</ItemDescription>
        <ItemTitle className="min-w-0 wrap-anywhere">{value}</ItemTitle>
      </ItemContent>
    </Item>
  );
}
