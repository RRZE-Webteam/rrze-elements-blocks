/// <reference lib="es2022.intl" />
import { create, getTextContent, toHTMLString } from '@wordpress/rich-text';
import { size } from 'lodash';
import type { InfoCardAttributes } from './types';

export type CardAppearance = 'marketing' | 'scientific';
type CardText = Partial<Pick<InfoCardAttributes, 'title' | 'subtitle' | 'scientificText'>>;
export const MARKETING_HEADLINE_LIMIT = 60;

const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : undefined;

/**
 * Resolves a block style, including the default that Gutenberg omits from className.
 *
 * @param className  - Style classes of the block that controls the appearance.
 * @param listLayout - Whether the container uses the scientific carousel default.
 * @returns The appearance used to display and edit the card.
 */
export function getCardAppearance(className: unknown, listLayout: boolean): CardAppearance {
  const classes = typeof className === 'string' ? className.split(/\s+/) : [];
  if (classes.includes('is-style-scientific')) return 'scientific';
  if (classes.includes('is-style-marketing')) return 'marketing';
  return listLayout ? 'scientific' : 'marketing';
}

/**
 * Reads a RichText attribute as a single line of visible text for a card label.
 *
 * @param html - Saved inline markup, possibly containing line breaks or entities.
 * @returns Decoded, whitespace-normalized text, or an empty string for a blank field.
 */
export function getCardPlainText(html?: string): string {
  return getTextContent(create({ html })).replace(/\s+/g, ' ').trim();
}

/**
 * Counts user-perceived characters, including combined accents and emoji.
 *
 * @param text - Visible text extracted from a card field.
 * @returns The count used by both the marketing headline meter and text transfer.
 */
export function countCardCharacters(text: string): number {
  return graphemes ? Array.from(graphemes.segment(text)).length : size(text);
}

/**
 * Seeds an empty destination field while keeping the original RichText source.
 *
 * @param attributes - Stored text fields of one original info card.
 * @param appearance - Destination style of its container.
 * @returns The single RichText attribute to write, or undefined if no copy is needed.
 */
export function getCardTextUpdate(attributes: CardText, appearance: CardAppearance): CardText | undefined {
  if (appearance === 'scientific') {
    if (getCardPlainText(attributes.scientificText)) return;
    const text = [attributes.subtitle, attributes.title].map(getCardPlainText).filter(Boolean).join(' – ');
    if (text) return { scientificText: toHTMLString({ value: create({ text }) }) };
    return;
  }

  if (getCardPlainText(attributes.title)) return;
  const caption = getCardPlainText(attributes.scientificText);
  if (caption && countCardCharacters(caption) <= MARKETING_HEADLINE_LIMIT) {
    return { title: toHTMLString({ value: create({ text: caption }) }) };
  }
}
