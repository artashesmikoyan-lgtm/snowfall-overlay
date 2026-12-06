import type { Snowfall } from './index.js';

export declare class SnowfallOverlayElement extends HTMLElement {
  static readonly observedAttributes: readonly string[];
  instance: Snowfall | null;
  connectedCallback(): void;
  disconnectedCallback(): void;
  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void;
}

export function defineSnowfallElement(tagName?: string): void;
