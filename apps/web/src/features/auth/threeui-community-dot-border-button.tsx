import type { AnchorHTMLAttributes, ReactNode } from 'react';

/**
 * Adapted from ThreeUI Community "Dot Border Button" (MIT).
 * Source: https://github.com/MengTo/threeui/blob/main/src/shaders/neuform-isolated/sources/dot-border-button.html
 * Catalog: https://threeui.com/buttons (Rectangle Buttons — Dot Border Button)
 *
 * The original preview is an isolated demo document. This adaptation keeps
 * the authored DOM/CSS treatment while using one native anchor as the
 * accessible action surface; authentication URLs and semantics stay with the
 * caller.
 */
export interface ThreeUiCommunityDotBorderButtonProps
  extends AnchorHTMLAttributes<HTMLAnchorElement> {
  children: ReactNode;
}

export function ThreeUiCommunityDotBorderButton({
  children,
  className = '',
  ...props
}: ThreeUiCommunityDotBorderButtonProps) {
  return (
    <a
      {...props}
      className={`threeui-community-dot-border-button${className ? ` ${className}` : ''}`}
    >
      <span className="threeui-community-dot-border-button__line threeui-community-dot-border-button__line--horizontal threeui-community-dot-border-button__line--top" aria-hidden="true" />
      <span className="threeui-community-dot-border-button__line threeui-community-dot-border-button__line--vertical threeui-community-dot-border-button__line--right" aria-hidden="true" />
      <span className="threeui-community-dot-border-button__line threeui-community-dot-border-button__line--horizontal threeui-community-dot-border-button__line--bottom" aria-hidden="true" />
      <span className="threeui-community-dot-border-button__line threeui-community-dot-border-button__line--vertical threeui-community-dot-border-button__line--left" aria-hidden="true" />
      <span className="threeui-community-dot-border-button__dot threeui-community-dot-border-button__dot--top-left" aria-hidden="true" />
      <span className="threeui-community-dot-border-button__dot threeui-community-dot-border-button__dot--top-right" aria-hidden="true" />
      <span className="threeui-community-dot-border-button__dot threeui-community-dot-border-button__dot--bottom-right" aria-hidden="true" />
      <span className="threeui-community-dot-border-button__dot threeui-community-dot-border-button__dot--bottom-left" aria-hidden="true" />
      <span className="threeui-community-dot-border-button__content">
        <span>{children}</span>
        <svg className="threeui-community-dot-border-button__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M17.6744 11.4075L15.7691 17.1233C15.7072 17.309 15.5586 17.4529 15.3709 17.5087L3.69348 20.9803C3.22819 21.1186 2.79978 20.676 2.95328 20.2155L6.74467 8.84131C6.79981 8.67588 6.92419 8.54263 7.08543 8.47624L12.472 6.25822C12.696 6.166 12.9535 6.21749 13.1248 6.38876L17.5294 10.7935C17.6901 10.9542 17.7463 11.1919 17.6744 11.4075Z" />
          <path d="M3.2959 20.6016L9.65986 14.2376" />
          <path d="M17.7917 11.0557L20.6202 8.22724C21.4012 7.44619 21.4012 6.17986 20.6202 5.39881L18.4989 3.27749C17.7178 2.49645 16.4515 2.49645 15.6704 3.27749L12.842 6.10592" />
          <path d="M11.7814 12.1163C11.1956 11.5305 10.2458 11.5305 9.66004 12.1163C9.07426 12.7021 9.07426 13.6519 9.66004 14.2376C10.2458 14.8234 11.1956 14.8234 11.7814 14.2376C12.3671 13.6519 12.3671 12.7021 11.7814 12.1163Z" />
        </svg>
      </span>
    </a>
  );
}
