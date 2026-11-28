"use client";

import * as React from "react"; // Explicitly import React
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"; // Import Popover components
import { Info } from "lucide-react";

interface InfoTooltipProps {
  content: React.ReactNode;
}

export default function InfoTooltip({ content }: InfoTooltipProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        {/* A real button: inside a <label>, a click on anything else is passed on to the field. */}
        <button
          type="button"
          aria-label="More information"
          className="cursor-pointer inline-flex items-center justify-center 
                     rounded-full transition-colors 
                     hover:text-primary focus-visible:ring-2 focus-visible:ring-offset-2 p-2"
        >
          <Info className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        className="w-fit max-w-60 text-sm p-3 z-50 break-words"
        align="start"
      >
        {content}
      </PopoverContent>
    </Popover>
  );
}
