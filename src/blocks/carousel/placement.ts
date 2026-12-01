import { store as blockEditorStore } from '@wordpress/block-editor';
import { select } from '@wordpress/data';

/**
 * Checks whether a carousel can render at a block's current position.
 *
 * @param clientId - Editor ID of the carousel or the slider being converted.
 * @param editor   - Selectors for the block's editor registry.
 * @returns Whether the block is at the document root or directly inside a dark group.
 */
export function canPlaceCarousel(clientId: string, editor = select(blockEditorStore)): boolean {
  const parentId = editor.getBlockRootClientId(clientId);
  if (parentId === '') return true;

  const parent = parentId ? editor.getBlock(parentId) : null;
  const classes = parent?.attributes.className;
  return parent?.name === 'core/group' && typeof classes === 'string'
    && classes.split(/\s+/).includes('is-style-dark');
}
