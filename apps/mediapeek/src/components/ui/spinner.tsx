import { Loading03Icon } from "@hugeicons/core-free-icons";
import { Icon } from "~/components/ui/icon";
import type React from "react";
import { cn } from "~/lib/utils";

export function Spinner({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Icon>, "icon">): React.ReactElement {
  return (
    <Icon icon={Loading03Icon}
      aria-label="Loading"
      className={cn("animate-spin", className)}
      role="status"
      {...props}
    />
  );
}
