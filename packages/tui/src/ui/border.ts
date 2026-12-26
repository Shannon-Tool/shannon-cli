export const EmptyBorder = {
  topLeft: "",
  bottomLeft: "",
  vertical: "",
  topRight: "",
  bottomRight: "",
  horizontal: " ",
  bottomT: "",
  topT: "",
  cross: "",
  leftT: "",
  rightT: "",
}

/** The rounded frame around everything that stands apart: the prompt, messages, questions and dialogs. */
export const Frame = { border: true as const, borderStyle: "rounded" as const }

/** A thin line down one side, for text that belongs to what is above it. */
export const Rail = {
  border: ["left" as const],
  customBorderChars: {
    ...EmptyBorder,
    vertical: "│",
  },
}
