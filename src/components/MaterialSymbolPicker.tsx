import "./editor-controls.scss";
import type {KeyboardEvent, ReactElement} from "react";
import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "@wordpress/element";
import {__} from "@wordpress/i18n";
import {
  Button,
  SearchControl,
  Spinner,
} from "@wordpress/components";
import {speak} from "@wordpress/a11y";
import {EuAiIcon, EU_AI_ICON_NAMES, searchEuAiIcons} from "./EuAiIcon";
import FAUEngineeringSymbol from "../_shared/icons/sprites/fau-icons/fau_engineering.svg";
import FAUDevelopingSymbol from "../_shared/icons/sprites/fau-icons/fau_developing.svg";
import FAUUnderstandingSymbol from "../_shared/icons/sprites/fau-icons/fau_understanding.svg";
import FAUTargetingSymbol from "../_shared/icons/sprites/fau-icons/fau_targeting.svg";
import FAUExploringSymbol from "../_shared/icons/sprites/fau-icons/fau_exploring.svg";

export const FAU_ICON_MAP: Record<string, ReactElement> = {
  fau_engineering: <FAUEngineeringSymbol />,
  fau_developing: <FAUDevelopingSymbol />,
  fau_understanding: <FAUUnderstandingSymbol />,
  fau_targeting: <FAUTargetingSymbol />,
  fau_exploring: <FAUExploringSymbol />,
};


interface MaterialSymbolPickerProps {
  attributes: {
    materialSymbol?: string;
  };
  setAttributes: (attributes: { materialSymbol: string }) => void;
}

type Maps = {
  popularity: string[];
  alphabetical: string[];
  keywords: Record<string, string[]>;
};

const PAGE_SIZE = 120;

/** Renders selectable Material Symbols and EU SVG labels without rerendering unchanged grids. */
const IconGrid = memo(function MaterialIconGrid({
                                          icons,
                                          selected,
                                          onClick,
                                        }: {
  icons: string[];
  selected?: string;
  onClick: (value: string) => void;
}) {
  const euIcons = icons.filter((icon) => EU_AI_ICON_NAMES.includes(icon));
  const materialIcons = icons.filter((icon) => !EU_AI_ICON_NAMES.includes(icon));
  return (
    <>
    {euIcons.length > 0 && <div className="rrze-editor-eu-ai-grid">
      {euIcons.map((icon) => (
        <Button
          key={icon}
          isPressed={icon === selected}
          onClick={() => onClick(icon)}
          className="rrze-editor-eu-ai-button"
          label={icon}
        >
          <EuAiIcon name={icon} style={{height: "64px", width: "100%"}} />
          <span className="rrze-editor-eu-ai-name">{icon}</span>
        </Button>
      ))}
    </div>}
    {materialIcons.length > 0 &&
    <div className="rrze-editor-icon-grid">
      {materialIcons.map((icon) => (
        <Button
          key={icon}
          isPressed={icon === selected}
          onClick={() => onClick(icon)}
          size="compact"
          className="elements-blocks-icon-Button"
          label={icon}
          showTooltip
        >
          <span className={`material-symbols-outlined ${icon}`}>{icon}</span>
        </Button>
      ))}
    </div>}
    </>
  );
});

/**
 * Offers a shared, searchable icon selection for blocks using the materialSymbol attribute.
 *
 * @param root0 - Current block attributes and their update callback.
 */
const MaterialSymbolPicker = ({attributes, setAttributes}: MaterialSymbolPickerProps) => {
  const {materialSymbol} = attributes;

  // Lazy-loaded data
  const [maps, setMaps] = useState<Maps | null>(null);
  const [loadingMaps, setLoadingMaps] = useState(true);

  // UI state
  const [searchQuery, setSearchQuery] = useState("");
  const [filteredIcons, setFilteredIcons] = useState<string[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [page, setPage] = useState(1);
  const [isPending, startTransition] = useTransition();
  const [isExclusive, setIsExclusive] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const EXCLUSIVE_ICONS = [
    { name: "fau_engineering", svg: <FAUEngineeringSymbol style={{height:"3rem", width:"3rem"}} /> },
    { name: "fau_developing", svg: <FAUDevelopingSymbol style={{height:"3rem", width:"3rem"}} /> },
    { name: "fau_understanding", svg: <FAUUnderstandingSymbol style={{height:"3rem", width:"3rem"}} /> },
    { name: "fau_targeting", svg: <FAUTargetingSymbol style={{height:"3rem", width:"3rem"}} /> },
    { name: "fau_exploring", svg: <FAUExploringSymbol style={{height:"3rem", width:"3rem"}} /> },
  ];

  const onChangeSearch = (value: string) => {
    if (value.trim()) {
      setSearchQuery(value);
    } else {
      setSearchQuery("");
      setFilteredIcons([]);
      setShowSearchResults(false);
    }
  };

  // Load big JSON maps on demand
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadingMaps(true);
        const [popularity, alphabetical, keywords] = await Promise.all([
          import(
            /* webpackChunkName: "ms-popularity" */ "./../_shared/icons/sprites/material-symbols/mapping/materialSymbolPopularityNames.json"
            ),
          import(
            /* webpackChunkName: "ms-alpha" */ "./../_shared/icons/sprites/material-symbols/mapping/materialSymbolAlphabeticalNames.json"
            ),
          import(
            /* webpackChunkName: "ms-kw" */ "./../_shared/icons/sprites/material-symbols/mapping/keyword-index-outlined-only.json"
            ),
        ]);

        if (!cancelled) {
          setMaps({
            popularity: (popularity as any).default,
            alphabetical: (alphabetical as any).default,
            keywords: (keywords as any).default as Record<string, string[]>,
          });
        }
      } finally {
        if (!cancelled) setLoadingMaps(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const onClickIconButton = useCallback(
    (iconValue: string) => {
      setAttributes({materialSymbol: iconValue === materialSymbol ? "" : iconValue});
    },
    [materialSymbol, setAttributes]
  );

  /** Searches Material Symbols and adds EU labels independently of Material keyword matches. */
  const searchIcons = useCallback(
    (raw: string): string[] => {
      if (!maps) return [];
      const q = raw.toLowerCase().trim();
      if (!q) return maps.popularity;

      const resultSet = new Set<string>();
      const materialQuery = q === "ki" ? "ai" : q;

      /**
       * Treats AI as a whole keyword so mail, air, banking and cooking do not match.
       *
       * @param candidate - Material keyword or icon name from the bundled search index.
       * @returns Whether the candidate matches the normalized Material search term.
       */
      const matchesMaterial = (candidate: string): boolean => {
        const normalized = candidate.toLowerCase();
        return materialQuery === "ai"
          ? normalized.split(/[\s_-]+/).includes("ai")
          : normalized.includes(materialQuery);
      };

      // 1) keyword index match
      for (const key in maps.keywords) {
        if (matchesMaterial(key)) {
          maps.keywords[key].forEach((icon) => resultSet.add(icon));
        }
      }

      // 2) fallback: icon name contains query
      if (resultSet.size === 0) {
        for (const icon of maps.alphabetical) {
          if (matchesMaterial(icon)) resultSet.add(icon);
        }
      }

      // 3) stable order: popularity index
      const idx = (name: string) => maps.popularity.indexOf(name);
      return [...searchEuAiIcons(q), ...Array.from(resultSet).sort((a, b) => idx(a) - idx(b))];
    },
    [maps]
  );

  const handleSearch = useCallback(() => {
    if (!maps) return;
    startTransition(() => {
      const results = searchIcons(searchQuery);
      setFilteredIcons(results);
      setShowSearchResults(true);
      setPage(1);
      speak(__("The search results got updated.", "rrze-elements-blocks"));
    });
  }, [maps, searchQuery, searchIcons]);

  // Only trigger search on Enter or button click
  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === "Enter") {
        event.preventDefault();
        handleSearch();
      }
    },
    [handleSearch]
  );

  // Visible pages (avoid rendering everything at once)
  const visibleSearchIcons = useMemo(
    () => filteredIcons.slice(0, PAGE_SIZE * page),
    [filteredIcons, page]
  );
  const visiblePopularIcons = useMemo(
    () => (maps ? maps.popularity.slice(0, PAGE_SIZE * page) : []),
    [maps, page]
  );

  // Initial load state (maps not yet available)
  if (loadingMaps) {
    return (
      <div style={{display: "grid", placeItems: "center", minHeight: 160}}>
        <Spinner/>
        <p>{__("Loading icons…", "rrze-elements-blocks")}</p>
      </div>
    );
  }

  return (
    <>
      <p>
        {__("Icons are provided by", "rrze-elements-blocks")}{" "}
        <a href="https://fonts.google.com/icons" target="_blank" rel="noopener noreferrer">
          Google Material Design Icons
        </a>
        {__(
          ". You can search for an icon by typing its name or relevant keywords in the search field below.",
          "rrze-elements-blocks"
        )}
      </p>

      <div className="rrze-editor-section">
        <div className="rrze-editor-section">
          <h2 className="rrze-editor-heading">{__("Search for an Icon", "rrze-elements-blocks")}</h2>
        </div>

        <SearchControl
          label={__("Select an icon", "rrze-elements-blocks")}
          value={searchQuery}
          onChange={onChangeSearch}
          onKeyDown={handleKeyDown}
          ref={searchInputRef}
          __nextHasNoMarginBottom
          help={__("Search for an icon in English.", "rrze-elements-blocks")}
        />
        <Button variant="secondary" onClick={handleSearch}>
          {__("Search for Icons", "rrze-elements-blocks")}
        </Button>

        {isPending && (
          <div style={{display: "flex", alignItems: "center", gap: 8, marginTop: 12}}>
            <Spinner/>
            <span>{__("Searching…", "rrze-elements-blocks")}</span>
          </div>
        )}

        {showSearchResults ? (
          <div className="rrze-editor-section">
            <h2 className="rrze-editor-heading">{__("Search Results", "rrze-elements-blocks")}</h2>
            <IconGrid
              icons={visibleSearchIcons}
              selected={materialSymbol}
              onClick={onClickIconButton}
            />
            {visibleSearchIcons.length < filteredIcons.length && (
              <div style={{display: "flex", justifyContent: "center", marginTop: 12}}>
                <Button onClick={() => setPage((p) => p + 1)}>
                  {__("Load more", "rrze-elements-blocks")}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="rrze-editor-section">
              <hr className="rrze-editor-divider" />
            </div>

            <Fragment>
              {materialSymbol && EU_AI_ICON_NAMES.includes(materialSymbol) ? (
                <EuAiIcon name={materialSymbol} className="elements-blocks-icon-selector-display" />
              ) : <span
                className={`elements-blocks-icon-selector-display material-symbols-outlined ${materialSymbol}`}
              >
                {materialSymbol}
              </span>}
              <Button variant="secondary" onClick={() => setAttributes({materialSymbol: ""})}>
                {__("Remove Icon", "rrze-elements-blocks")}
              </Button>
            </Fragment>

            <div className="rrze-editor-section">
              <h2 className="rrze-editor-heading">{__("Material Symbols", "rrze-elements-blocks")}</h2>
              <IconGrid
                icons={visiblePopularIcons}
                selected={materialSymbol}
                onClick={onClickIconButton}
              />
              {maps && visiblePopularIcons.length < maps.popularity.length && (
                <div style={{display: "flex", justifyContent: "center", marginTop: 12}}>
                  <Button variant={"secondary"} onClick={() => setPage((p) => p + 1)}>
                    {__("Load more", "rrze-elements-blocks")}
                  </Button>
                </div>
              )}
                {!isExclusive ? (
                  <Button variant={"tertiary"} onClick={() => setIsExclusive(true)}>
                    {__("Show FAU-exclusive Icons", "rrze-elements-blocks")}
                  </Button>
                ) : (
                  <>
                    <h2 className="rrze-editor-heading">{__("FAU-exklusive Icons", "rrze-elements-blocks")}</h2>
                    <br/>
                    <div className="rrze-editor-icon-grid rrze-editor-icon-grid--exclusive">
                      {EXCLUSIVE_ICONS.map(({name, svg}) => (
                        <Button
                          key={name}
                          onClick={() => onClickIconButton(name)}
                          size="compact"
                          className="fau-exclusive-icon-button"
                          label={name}
                          showTooltip
                        >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        {svg}
          <span>{name}</span>
      </span>
                        </Button>
                      ))}
                    </div>
                    <br/>
                      <Button variant="tertiary" onClick={() => setIsExclusive(false)}>
                        {__("Back to Material Symbols", "rrze-elements-blocks")}
                      </Button>
                  </>
                )}
            </div>
          </>
        )}
      </div>
    </>
  );
};

export {MaterialSymbolPicker};
