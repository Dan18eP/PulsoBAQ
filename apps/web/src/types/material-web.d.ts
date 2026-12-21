import type { DetailedHTMLProps, HTMLAttributes } from "react";

type WebComponentProps<T = HTMLElement> = DetailedHTMLProps<
  HTMLAttributes<T>,
  T
> & {
  [key: string]: unknown;
};

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "md-filled-button": WebComponentProps;
      "md-filled-tonal-button": WebComponentProps;
      "md-outlined-button": WebComponentProps;
      "md-text-button": WebComponentProps;
      "md-outlined-text-field": WebComponentProps;
      "md-outlined-select": WebComponentProps;
      "md-select-option": WebComponentProps;
      "md-chip-set": WebComponentProps;
      "md-filter-chip": WebComponentProps;
      "md-tabs": WebComponentProps;
      "md-primary-tab": WebComponentProps;
      "md-switch": WebComponentProps;
      "md-linear-progress": WebComponentProps;
    }
  }
}
