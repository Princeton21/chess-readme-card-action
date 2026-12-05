// Card themes (the panel) and board colours. Original shades, deliberately not chess.com's
// palettes, which its API page names as protected IP ("board color palettes, piece designs ...").
// bg/edge/ink/sub: panel; g/gT/gL/gR: green accent and its 3D faces; r/d: loss/draw;
// stone*: neutral 3D blocks; wood/woodD: board rim; glow: soft light behind 3D objects.
export const THEMES = {
  dark:  {name: "Dark",  bg: "#262421", edge: "#3A3733", ink: "#F2F0EB", sub: "#A39E94", faint: "#5E5A53", g: "#86B05A", gT: "#9CC56C", gL: "#6F9447", gR: "#587A37", r: "#E0634F", d: "#8E8A82", stone: "#46423D", stoneT: "#5A5650", stoneR: "#34312D", wood: "#5A4532", woodD: "#3E2F22", track: "#3A3733"},
  light: {name: "Light", bg: "#FFFFFF", edge: "#E3E0D8", ink: "#1F1D1A", sub: "#66615A", faint: "#B9B4AA", g: "#5F8F3A", gT: "#86B05A", gL: "#6F9447", gR: "#587A37", r: "#C2412F", d: "#8E8A82", stone: "#D9D5CC", stoneT: "#ECE9E2", stoneR: "#C4BFB4", wood: "#8A6A4A", woodD: "#6A4F36", track: "#E6E3DC"}
};

// L/D: light and dark squares; hl: last-move highlight.
export const BOARDS = {
  green:  {name: "Green",  L: "#E6E4CC", D: "#6E8F4D", hl: "#E2DE6A"},
  walnut: {name: "Walnut", L: "#EBD9B8", D: "#A6774F", hl: "#E8CF6A"},
  slate:  {name: "Slate",  L: "#DCE3EA", D: "#6F8496", hl: "#D9D36A"}
};
