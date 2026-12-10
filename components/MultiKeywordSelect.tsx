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
import { v4 as uuidv4 } from "uuid";
import { X, Check, ChevronsUpDown, Loader2, Plus } from "lucide-react";
import { cn } from "@/utils/utils";
import { VariableSizeList } from "react-window";
import AutoSizer from "react-virtualized-auto-sizer";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import {
  Command,
  CommandGroup,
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

export interface GenericFormData {
  [key: string]: string | number | string[];
}

interface MultiKeywordSelectProps {
  name: keyof GenericFormData;
  onChange: (name: keyof GenericFormData, keywords: string[]) => void;
  placeholder?: string;
  initialKeywords?: string[];
  className?: string;
  label?: string;
  availableItems?: string[];
  isVirtualized?: boolean;
  /** Lets the user add what they typed in the search box when it isn't listed. */
  allowCustom?: boolean;
  loading?: boolean;
  header?: {
    heading: string;
    description?: string;
  };
  isSingleSelect?: boolean;
  /** The most values that can be selected. No limit when omitted. */
  maxItems?: number;
  /**
   * For a list searched on the server: `availableItems` are already the matches
   * for `term`, so they aren't filtered again here.
   */
  search?: {
    term: string;
    onTermChange: (term: string) => void;
    loading: boolean;
    emptyMessage: string;
  };
}

/** Two spellings with the same key are the same value. */
const keyOf = (value: string) => value.trim().toLowerCase();

export default function MultiKeywordSelect({
  name,
  onChange,
  placeholder = "Select items...",
  initialKeywords = [],
  className = "",
  availableItems = [],
  isVirtualized = false,
  allowCustom = false,
  loading = false,
  header,
  isSingleSelect = false,
  maxItems,
  search,
}: MultiKeywordSelectProps) {
  const [open, setOpen] = useState(false);
  const [localSearchTerm, setLocalSearchTerm] = useState("");
  const searchTerm = search ? search.term : localSearchTerm;
  const setSearchTerm = search ? search.onTermChange : setLocalSearchTerm;
  const isDesktop = useMediaQuery("(min-width: 768px)");

  // One entry per key: the list's first spelling.
  const listed = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const item of availableItems) {
      if (!byKey.has(keyOf(item))) byKey.set(keyOf(item), item);
    }
    return byKey;
  }, [availableItems]);

  // The selected values, one per key, spelled the way the list spells them.
  const selected = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const value of initialKeywords) {
      const key = keyOf(value);
      if (!byKey.has(key)) byKey.set(key, listed.get(key) ?? value);
    }
    return [...byKey.values()];
  }, [initialKeywords, listed]);

  const displayedKeywords = useMemo(() => {
    return selected.map((content) => ({ id: uuidv4(), content }));
  }, [selected]);

  const filteredAvailableItems = useMemo(() => {
    const items = [...listed.values()];
    if (search) return items;
    // Added values join the list, so they can be unticked there too.
    const added = allowCustom
      ? selected.filter((item) => !listed.has(keyOf(item)))
      : [];
    return [...added, ...items].filter((item) =>
      item.toLowerCase().includes(keyOf(searchTerm)),
    );
  }, [listed, searchTerm, search, allowCustom, selected]);

  // A saved list already over the limit is kept; it just can't grow.
  const atLimit =
    !isSingleSelect && maxItems !== undefined && selected.length >= maxItems;
  const limitMessage = atLimit
    ? `Limit of ${maxItems} reached. Remove one to add another.`
    : undefined;

  const typed = searchTerm.trim();
  const customItem =
    !atLimit &&
    allowCustom &&
    typed &&
    !listed.has(keyOf(typed)) &&
    !selected.some((item) => keyOf(item) === keyOf(typed))
      ? typed
      : undefined;

  const addKeyword = useCallback(
    (contentToAdd: string) => {
      const trimmed = contentToAdd.trim();
      if (!trimmed || atLimit || selected.some((k) => keyOf(k) === keyOf(trimmed))) {
        return;
      }
      if (isSingleSelect) {
        onChange(name, [trimmed]);
      } else {
        onChange(name, [...selected, trimmed]);
      }
      setSearchTerm("");
    },
    [name, onChange, selected, atLimit, isSingleSelect, setSearchTerm],
  );

  const removeKeyword = useCallback(
    (contentToRemove: string) => {
      onChange(
        name,
        selected.filter((content) => content !== contentToRemove),
      );
    },
    [name, onChange, selected],
  );

  return (
    <div className={cn("flex flex-col gap-2 ", className)}>
      {isDesktop ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="w-full justify-between font-normal text-muted-foreground"
            >
              <span className="truncate">
                {selected.length > 0
                  ? `${selected.length} items selected`
                  : placeholder}
              </span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>

          <PopoverContent className="p-0 " style={{ pointerEvents: "auto" }}>
            <ItemsList
              searchTerm={searchTerm}
              setSearchTerm={setSearchTerm}
              isVirtualized={isVirtualized}
              filteredAvailableItems={filteredAvailableItems}
              Row={Row}
              initialKeywords={selected}
              addKeyword={addKeyword}
              removeKeyword={removeKeyword}
              name={name}
              header={header}
              loading={loading}
              search={search}
              customItem={customItem}
              limitMessage={limitMessage}
            />
          </PopoverContent>
        </Popover>
      ) : (
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              className="w-full justify-between font-normal text-muted-foreground"
            >
              <span className="truncate">{placeholder}</span>
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </DrawerTrigger>
          <DrawerContent className="p-0 ">
            <DrawerHeader>
              <DrawerTitle></DrawerTitle>
              <DrawerDescription>
                {selected.length} items selected
              </DrawerDescription>
            </DrawerHeader>
            <div className=" border-t">
              <ItemsList
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                isVirtualized={isVirtualized}
                filteredAvailableItems={filteredAvailableItems}
                Row={Row}
                initialKeywords={selected}
                addKeyword={addKeyword}
                removeKeyword={removeKeyword}
                name={name}
                loading={loading}
                search={search}
                customItem={customItem}
                limitMessage={limitMessage}
                customOnTop
              />
            </div>
          </DrawerContent>
        </Drawer>
      )}

      {displayedKeywords.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {displayedKeywords.map(({ content, id }) => (
            <span
              key={id}
              className="flex min-w-0 max-w-full items-center gap-0.5 rounded-full border py-0.5 pl-2.5 pr-1 text-sm"
            >
              <span className="min-w-0 truncate" title={content}>{content}</span>
              <button
                type="button"
                onClick={() => removeKeyword(content)}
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

const Row = React.memo(
  ({
    index,
    style,
    data,
    name,
    loading,
  }: {
    index: number;
    style: CSSProperties;
    data: {
      filteredAvailableItems: string[];
      initialKeywords: string[];
      addKeyword: (keyword: string) => void;
      removeKeyword: (keyword: string) => void;
      onResize: (index: number, size: number) => void;
      atLimit: boolean;
    };
    name: keyof GenericFormData;
    loading: boolean;
  }): ReactElement => {
    Row.displayName = "Row";
    const {
      filteredAvailableItems,
      initialKeywords,
      addKeyword,
      removeKeyword,
      onResize,
      atLimit,
    } = data;
    const itemData = filteredAvailableItems[index];
    const rowRef = useRef<HTMLDivElement>(null);

    const checked = initialKeywords.includes(itemData);

    useEffect(() => {
      if (rowRef.current) {
        const height = rowRef.current.scrollHeight;
        onResize(index, height);
      }
    }, [index, onResize, itemData]);

    return (
      <div style={style}>
        <div ref={rowRef} className="py-2">
          <CommandItem
            value={itemData}
            onSelect={() => {
              if (checked) {
                removeKeyword(itemData);
              } else {
                addKeyword(itemData);
              }
            }}
            disabled={
              (checked && name === "profile") ||
              (!checked && atLimit) ||
              loading
            }
            className="cursor-pointer"
          >
            <Check
              className={cn(
                "mr-2 h-4 w-4",
                checked ? "opacity-100" : "opacity-0",
              )}
            />
            {itemData}
          </CommandItem>
        </div>
      </div>
    );
  },
);

function ItemsList({
  searchTerm,
  setSearchTerm,
  isVirtualized,
  filteredAvailableItems,
  Row,
  initialKeywords,
  addKeyword,
  removeKeyword,
  name,
  header,
  loading,
  search,
  customItem,
  limitMessage,
  customOnTop = false,
}: {
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  isVirtualized: boolean;
  filteredAvailableItems: string[];
  Row: React.MemoExoticComponent<
    ({
      index,
      style,
      data,
      loading,
    }: {
      index: number;
      style: CSSProperties;
      data: {
        filteredAvailableItems: string[];
        initialKeywords: string[];
        addKeyword: (keyword: string) => void;
        removeKeyword: (keyword: string) => void;
        onResize: (index: number, size: number) => void;
        atLimit: boolean;
      };
      name: keyof GenericFormData;
      loading: boolean;
    }) => ReactElement
  >;
  initialKeywords: string[];
  addKeyword: (keyword: string) => void;
  removeKeyword: (keyword: string) => void;
  name: keyof GenericFormData;
  header?: {
    heading: string;
    description?: string;
  };
  loading: boolean;
  search?: MultiKeywordSelectProps["search"];
  customItem?: string;
  limitMessage?: string;
  /**
   * Puts the "Add" row under the input instead of after the results. On a phone
   * the keyboard's suggestion bar can cover the bottom of the drawer.
   */
  customOnTop?: boolean;
}) {
  const atLimit = !!limitMessage;
  const [rowHeights, setRowHeights] = useState<Record<string, number>>({});
  const listRef = useRef<VariableSizeList | null>(null);

  const handleResize = useCallback(
    (index: number, size: number) => {
      if (rowHeights[index] !== size) {
        setRowHeights((prev) => ({ ...prev, [index]: size }));
        if (listRef.current) {
          listRef.current.resetAfterIndex(index);
        }
      }
    },
    [rowHeights],
  );

  const RowWithDynamicHeight = useCallback(
    ({ index, style }: { index: number; style: CSSProperties }) => (
      <Row
        index={index}
        style={style}
        name={name}
        data={{
          filteredAvailableItems,
          initialKeywords,
          addKeyword,
          removeKeyword,
          onResize: handleResize,
          atLimit,
        }}
        loading={loading}
      />
    ),
    [
      filteredAvailableItems,
      initialKeywords,
      addKeyword,
      removeKeyword,
      handleResize,
      atLimit,
      Row,
      name,
      loading,
    ],
  );

  const getItemSize = useCallback(
    (index: number) => {
      return rowHeights[index] || 40;
    },
    [rowHeights],
  );

  // On desktop it goes after the matches, so Enter picks a listed item when one
  // matches.
  const addRow = customItem && (
    <CommandGroup
      className={cn("shrink-0", customOnTop ? "border-b" : "border-t")}
    >
      <CommandItem
        value={`add:${customItem}`}
        onSelect={() => addKeyword(customItem)}
        className="cursor-pointer"
      >
        <Plus className="mr-2 h-4 w-4 shrink-0" />
        <span className="min-w-0 truncate">Add &quot;{customItem}&quot;</span>
      </CommandItem>
    </CommandGroup>
  );

  return (
    <Command shouldFilter={false}>
      <CommandInput
        placeholder="Search..."
        value={searchTerm}
        onValueChange={setSearchTerm}
      />
      {/* A fixed height: the results give up room to the "Add" row, so the
          popover and drawer never resize while typing. */}
      <CommandList className="h-64 [&>[cmdk-list-sizer]]:flex [&>[cmdk-list-sizer]]:h-full [&>[cmdk-list-sizer]]:flex-col">
        {/* Inside the fixed-height list, so the results give up the room. */}
        {customOnTop && addRow}
        <div className="flex min-h-0 flex-1 flex-col p-1">
          {header?.heading && (
            <div className="flex flex-col gap-2 px-2 py-1.5 text-xs font-medium text-muted-foreground">
              <div className="font-semibold">{header.heading}</div>
              {header.description && <div>{header.description}</div>}
            </div>
          )}
          {filteredAvailableItems.length === 0 &&
            (search?.loading ? (
              <div role="status" className="flex flex-1 items-center justify-center">
                <Loader2 className="animate-spin text-muted-foreground" />
                <span className="sr-only">Searching</span>
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center px-4 text-center text-sm text-muted-foreground">
                {search ? search.emptyMessage : "No items available"}
              </div>
            ))}
          {isVirtualized
            ? filteredAvailableItems.length > 0 && (
                <div className="min-h-0 w-full flex-1">
                  <AutoSizer>
                    {({ height, width }) => (
                      <VariableSizeList
                        ref={listRef}
                        height={height}
                        itemCount={filteredAvailableItems.length}
                        itemSize={getItemSize}
                        width={width}
                      >
                        {RowWithDynamicHeight}
                      </VariableSizeList>
                    )}
                  </AutoSizer>
                </div>
              )
            : filteredAvailableItems.length > 0 && (
                <div className="min-h-0 flex-1 overflow-y-auto">
                  {filteredAvailableItems.map((item) => (
                    <CommandItem
                      key={item}
                      value={item}
                      disabled={
                        initialKeywords.includes(item)
                          ? name === "profile"
                          : atLimit
                      }
                      onSelect={() => {
                        if (initialKeywords.includes(item)) {
                          removeKeyword(item);
                        } else {
                          addKeyword(item);
                        }
                      }}
                    >
                      <Check
                        className={cn(
                          "mr-2 h-4 w-4",
                          initialKeywords.includes(item)
                            ? "opacity-100"
                            : "opacity-0",
                        )}
                      />
                      {item}
                    </CommandItem>
                  ))}
                </div>
              )}
        </div>
        {limitMessage && (
          <p
            role="status"
            className="shrink-0 border-t px-3 py-2 text-xs text-muted-foreground"
          >
            {limitMessage}
          </p>
        )}
        {!customOnTop && addRow}
      </CommandList>
    </Command>
  );
}
