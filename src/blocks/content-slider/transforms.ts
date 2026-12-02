import { createBlock, type Block, type BlockConfiguration } from '@wordpress/blocks';
import carousel from '../carousel/block.json';
import { canPlaceCarousel } from '../carousel/placement';
import { getCardAppearance, getCardTextUpdate } from '../info-card/appearance';
import slider from './block.json';

/**
 * Builds a transform that lets the target supply its own card layout.
 *
 * @param target - Registered name of the destination block.
 * @returns A Gutenberg single-block transform callback.
 */
function transformTo(target: string) {
  /**
   * Transfers cards to the new parent and seeds labels if its default changes their appearance.
   *
   * @param attributes  - Source block attributes, including shared block supports.
   * @param innerBlocks - Original cards in document order.
   * @returns The destination block with its own layout defaults.
   */
  return function transform(attributes: Block['attributes'], innerBlocks: Block[]): Block {
    const destination = createBlock(target, { ...attributes, cardListLayout: undefined }, innerBlocks);
    const sourceStyle = getCardAppearance(attributes.className, attributes.cardListLayout === true);
    const targetStyle = getCardAppearance(destination.attributes.className, destination.attributes.cardListLayout === true);
    if (sourceStyle === targetStyle) return destination;

    return {
      ...destination,
      innerBlocks: innerBlocks.map((card) => {
        if (card.name !== 'rrze-elements/info-card') return card;
        const update = getCardTextUpdate(card.attributes, targetStyle);
        return update ? { ...card, attributes: { ...card.attributes, ...update } } : card;
      }),
    };
  };
}

const transforms: BlockConfiguration['transforms'] = {
  from: [{
    type: 'block',
    blocks: [carousel.name],
    transform: transformTo(slider.name),
  }],
  to: [{
    type: 'block',
    blocks: [carousel.name],
    /**
     * Offers the carousel only where it can render in the frontend.
     *
     * @param _attributes - Source attributes supplied by Gutenberg.
     * @param block       - The selected slider.
     * @returns Whether the carousel is available at this position.
     */
    isMatch(_attributes, block: Block) {
      return canPlaceCarousel(block.clientId);
    },
    transform: transformTo(carousel.name),
  }],
};

export default transforms;
