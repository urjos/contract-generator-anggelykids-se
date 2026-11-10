import { Text, type TextProps } from "react-native";

import { cn } from "@/lib/cn";

type AppTextProps = TextProps & {
  className?: string;
};

const FONT_SIZE_REGEX = /\btext-(xs|sm|base|lg|xl|[2-9]xl|label|body)\b/;

export function AppText({ className, ...props }: AppTextProps) {
  const hasCustomSize = className && FONT_SIZE_REGEX.test(className);

  return (
    <Text
      className={cn(!hasCustomSize && "text-base", "text-ink", className)}
      {...props}
    />
  );
}
