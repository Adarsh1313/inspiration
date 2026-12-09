import { SHELVES, type Shelf, type SourceType } from "@hub/capture";
import type { SourceFilter } from "./gallery";

export const SOURCE_LABEL: Record<SourceType, string> = {
  "x-post": "X",
  github: "GitHub",
  reddit: "Reddit",
  youtube: "YouTube",
  site: "Site",
  video: "Video",
  linkedin: "LinkedIn",
};

/** Filter chips group several source types, so they borrow the one label table above. */
export const SOURCE_FILTER_LABEL: Record<SourceFilter, string> = {
  x: SOURCE_LABEL["x-post"],
  github: SOURCE_LABEL.github,
  site: SOURCE_LABEL.site,
  youtube: SOURCE_LABEL.youtube,
};

export const SHELF_LABEL: Record<Shelf, string> = {
  "landing-pages-portfolios": "Sites & portfolios",
  "motion-interactions": "Motion",
  "agent-skills": "Agent skills",
  "backgrounds-assets": "Backgrounds",
  typography: "Type",
  "tools-directories": "Tools",
  "talks-people": "People & talks",
  "anti-slop": "Anti-slop",
};

/** One line shown on hover in the shelf list. */
export const SHELF_HINT: Record<Shelf, string> = {
  "landing-pages-portfolios": "Landing pages, portfolios and full-site layouts",
  "motion-interactions": "Motion clips, transitions and micro-interactions",
  "agent-skills": "Skills and prompts for coding agents",
  "backgrounds-assets": "Backgrounds, textures and reusable assets",
  typography: "Typefaces, pairings and type treatments",
  "tools-directories": "Tools and directories of more references",
  "talks-people": "Designers, engineers and their talks",
  "anti-slop": "Checklists for avoiding AI-looking UI",
};

export const SHELF_OPTIONS = SHELVES.map((value) => ({ value, label: SHELF_LABEL[value] }));
