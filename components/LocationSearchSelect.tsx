"use client";

import React, {
  useState,
  useCallback,
  useMemo,
  CSSProperties,
  ReactElement,
  useRef,
  useEffect,
} from "react";
import useSWR from "swr";
import { X, Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { cn, fetcher } from "@/utils/utils";
import { VariableSizeList } from "react-window";
import AutoSizer from "react-virtualized-auto-sizer";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "./ui/drawer";
import { useDebounce } from "@/hooks/useDebounce";
import { parsePlace } from "@/helpers/locations/place";

export interface GenericFormData {
  [key: string]: string | number | string[];
}

interface LocationSearchSelectProps {
  /** For the trigger, so a `Label` can point at it. */
  id?: string;
  name: keyof GenericFormData;
  onChange: (name: keyof GenericFormData, keywords: string[]) => void;
  placeholder?: string;
  initialLocations?: string[];
  className?: string;
  showBadges?: boolean;
  isSingleSelect?: boolean;
  /** The trigger can't be opened and the badges can't be removed. */
  disabled?: boolean;
  /** For a trigger labelled by text that isn't a `Label`. */
  ariaLabelledBy?: string;
  /** Cities are listed and saved as "City, State, Country". */
  detailed?: boolean;
}

export default function LocationSearchSelect({
  id,
  name,
  onChange,
  placeholder = "Search cities or countries...",
  initialLocations = [],
  className = "",
  showBadges = true,
  isSingleSelect = false,
  disabled = false,
  ariaLabelledBy,
  detailed = false,
}: LocationSearchSelectProps) {
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const isDesktop = useMediaQuery("(min-width: 768px)");

  const debouncedQuery = useDebounce(searchTerm, 300);

  const { data: apiResponse, isValidating: loading } = useSWR(
    open ? `/api/locations?query=${encodeURIComponent(debouncedQuery)}${detailed ? "&detailed=1" : ""}` : null,
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      dedupingInterval: 30000,
    },
  );

  const availableItems = useMemo(() => {
    if (!apiResponse?.data) return [{ location: "Remote" }];
    return apiResponse.data;
  }, [apiResponse]);

  const addLocation = useCallback(
    (locationToAdd: string) => {
      const trimmed = locationToAdd.trim();
      if (
        !trimmed ||
        initialLocations.some((k) => k.toLowerCase() === trimmed.toLowerCase())
      ) {
        return;
      }
      if (isSingleSelect) {
        onChange(name, [trimmed]);
        setOpen(false); // Auto close dropdown on single select item target
      } else {
        // A fuller value replaces the bare city it was saved as before.
        const city = trimmed.includes(",") ? parsePlace(trimmed).city.toLowerCase() : null;
        onChange(name, [...initialLocations.filter((k) => k.toLowerCase() !== city), trimmed]);
      }
    },
    [name, onChange, initialLocations, isSingleSelect],
  );

  const removeLocation = useCallback(
    (locationToRemove: string) => {
      onChange(
        name,
        initialLocations.filter((loc) => loc !== locationToRemove),
      );
    },
    [name, onChange, initialLocations],
  );

  const renderContent = () => (
    <ItemsList
      searchTerm={searchTerm}
      setSearchTerm={setSearchTerm}
      availableItems={availableItems}
      initialLocations={initialLocations}
      addLocation={addLocation}
      removeLocation={removeLocation}
      loading={loading}
    />
  );

  return (
    <div className={cn("flex flex-col gap-2 ", className)}>
      {isDesktop ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              id={id}
              variant="outline"
              role="combobox"
              aria-expanded={open}
              aria-labelledby={ariaLabelledBy}
              disabled={disabled}
              className="w-full justify-between text-muted-foreground"
            >
              <span className="truncate">
                {initialLocations.length > 0
                  ? isSingleSelect
                    ? initialLocations[0]
                    : `${initialLocations.length} items selected`
                  : placeholder}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>

          <PopoverContent className="p-0 " style={{ pointerEvents: "auto" }}>
            {renderContent()}
          </PopoverContent>
        </Popover>
      ) : (
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerTrigger asChild>
            <Button
              id={id}
              variant="outline"
              role="combobox"
              aria-expanded={open}
              aria-labelledby={ariaLabelledBy}
              disabled={disabled}
              className="w-full justify-between text-muted-foreground"
            >
              <span className="truncate">
                {isSingleSelect && initialLocations.length > 0
                  ? initialLocations[0]
                  : placeholder}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle></DrawerTitle>
              <DrawerDescription>
                {initialLocations.length} items selected
              </DrawerDescription>
            </DrawerHeader>
            <div className="border-t">{renderContent()}</div>
          </DrawerContent>
        </Drawer>
      )}

      {initialLocations.length > 0 && showBadges && !isSingleSelect && (
        <div className="flex flex-wrap gap-2">
          {initialLocations.map((loc) => (
            <span
              key={loc}
              className="flex min-w-0 max-w-full items-center gap-0.5 rounded-full border py-0.5 pl-2.5 pr-1 text-sm"
            >
              <span className="min-w-0 truncate" title={loc}>{loc}</span>
              <button
                type="button"
                aria-label={`Remove ${loc}`}
                disabled={disabled}
                onClick={() => removeLocation(loc)}
                className="shrink-0 rounded-full p-0.5 text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

interface RowProps {
  index: number;
  style: CSSProperties;
  data: {
    availableItems: { location: string }[];
    initialLocations: string[];
    addLocation: (loc: string) => void;
    removeLocation: (loc: string) => void;
    onResize: (index: number, size: number) => void;
  };
}

const Row = React.memo(({ index, style, data }: RowProps): ReactElement => {
  const {
    availableItems,
    initialLocations,
    addLocation,
    removeLocation,
    onResize,
  } = data;
  const itemData = availableItems[index]?.location;
  const rowRef = useRef<HTMLDivElement>(null);

  const checked = initialLocations.includes(itemData);

  useEffect(() => {
    if (rowRef.current) {
      onResize(index, rowRef.current.scrollHeight);
    }
  }, [index, onResize, itemData]);

  if (!itemData) return <div style={style} />;

  return (
    <div style={style}>
      <div ref={rowRef} className="py-0.5 px-1">
        <CommandItem
          value={itemData}
          onSelect={() => {
            if (checked) {
              removeLocation(itemData);
            } else {
              addLocation(itemData);
            }
          }}
          className="cursor-pointer flex items-center"
        >
          <Check
            className={cn(
              "mr-2 h-4 w-4 shrink-0",
              checked ? "opacity-100" : "opacity-0",
            )}
          />
          <span className="truncate">{itemData}</span>
        </CommandItem>
      </div>
    </div>
  );
});
Row.displayName = "Row";

function ItemsList({
  searchTerm,
  setSearchTerm,
  availableItems,
  initialLocations,
  addLocation,
  removeLocation,
  loading,
}: {
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  availableItems: { location: string }[];
  initialLocations: string[];
  addLocation: (loc: string) => void;
  removeLocation: (loc: string) => void;
  loading: boolean;
}) {
  const [rowHeights, setRowHeights] = useState<Record<string, number>>({});
  const listRef = useRef<VariableSizeList | null>(null);

  const handleResize = useCallback((index: number, size: number) => {
    setRowHeights((prev) => {
      if (prev[index] === size) return prev;
      return { ...prev, [index]: size };
    });
    if (listRef.current) {
      listRef.current.resetAfterIndex(index);
    }
  }, []);

  const getItemSize = useCallback(
    (index: number) => rowHeights[index] || 38,
    [rowHeights],
  );

  const RowWithDynamicHeight = useCallback(
    ({ index, style }: { index: number; style: CSSProperties }) => (
      <Row
        index={index}
        style={style}
        data={{
          availableItems,
          initialLocations,
          addLocation,
          removeLocation,
          onResize: handleResize,
        }}
      />
    ),
    [
      availableItems,
      initialLocations,
      addLocation,
      removeLocation,
      handleResize,
    ],
  );

  return (
    <Command shouldFilter={false}>
      <CommandInput
        placeholder="Search cities or countries..."
        value={searchTerm}
        onValueChange={setSearchTerm}
      />
      {/* A fixed height, so the popover and drawer never resize while searching. */}
      <CommandList className="h-64 [&>[cmdk-list-sizer]]:flex [&>[cmdk-list-sizer]]:h-full [&>[cmdk-list-sizer]]:flex-col">
        <div className="flex min-h-0 flex-1 flex-col p-1">
          {loading ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="animate-spin text-muted-foreground" />
            </div>
          ) : availableItems.length === 0 ? (
            <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
              No matching items found
            </div>
          ) : (
            <>
              {!searchTerm && <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Suggested</div>}
              <div className="min-h-0 w-full flex-1">
                <AutoSizer>
                  {({ height, width }) => (
                    <VariableSizeList
                      ref={listRef}
                      height={height}
                      itemCount={availableItems.length}
                      itemSize={getItemSize}
                      width={width}
                    >
                      {RowWithDynamicHeight}
                    </VariableSizeList>
                  )}
                </AutoSizer>
              </div>
            </>
          )}
        </div>
      </CommandList>
    </Command>
  );
}
