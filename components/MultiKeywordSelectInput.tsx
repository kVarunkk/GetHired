"use client";

import { memo } from "react";
import MultiKeywordSelect, { GenericFormData } from "./MultiKeywordSelect";

interface MultiKeywordSelectInputProps {
  name: keyof GenericFormData;
  onChange: (name: keyof GenericFormData, keywords: string[]) => void;
  placeholder?: string;
  initialKeywords?: string[];
  className?: string;
  label?: string;
  availableItems?: string[];
  maxItems?: number;
}

/** A multi-select that also takes values that aren't in its list. */
export default memo(function MultiKeywordSelectInput({
  placeholder = "Select or add...",
  ...props
}: MultiKeywordSelectInputProps) {
  return (
    <MultiKeywordSelect
      {...props}
      placeholder={placeholder}
      isVirtualized
      allowCustom
    />
  );
});
