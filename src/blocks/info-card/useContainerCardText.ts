import { store as blockEditorStore } from '@wordpress/block-editor';
import { useRegistry, useSelect } from '@wordpress/data';
import { useEffect, useRef } from '@wordpress/element';
import { getCardAppearance, getCardTextUpdate, type CardAppearance } from './appearance';
import type { InfoCardAttributes } from './types';

/**
 * Copies missing labels when cards enter a container or its effective style changes.
 *
 * @param clientId - Editor ID of the carousel or content slider.
 * @returns The IDs of its direct children in document order.
 */
export function useContainerCardText(clientId: string): string[] {
  const registry = useRegistry();
  const { cardIds, appearance } = useSelect((select) => {
    const editor = select(blockEditorStore);
    const attributes = editor.getBlockAttributes(clientId);
    return {
      cardIds: editor.getBlockOrder(clientId),
      appearance: getCardAppearance(attributes?.className, attributes?.cardListLayout === true),
    };
  }, [clientId]);
  const previous = useRef<{ clientId: string; cardIds: string[]; appearance: CardAppearance } | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = { clientId, cardIds, appearance };
    if (!before || before.clientId !== clientId) return;

    const editor = registry.select(blockEditorStore);
    // Undo/redo restores the block tree with fresh order arrays as a non-persistent change.
    // Consecutive style selections can also be non-persistent, but keep the same order array.
    if (before.cardIds !== cardIds && !editor.isLastBlockChangePersistent()) return;

    const existingIds = new Set(before.cardIds);
    const updates: Record<string, Partial<InfoCardAttributes>> = {};
    for (const id of cardIds) {
      if (before.appearance === appearance && existingIds.has(id)) continue;
      const card = editor.getBlock(id);
      if (card?.name !== 'rrze-elements/info-card') continue;
      const attributes = card.attributes as Partial<InfoCardAttributes>;
      const update = getCardTextUpdate(attributes, appearance);
      if (update) updates[id] = update;
    }

    const actions = registry.dispatch(blockEditorStore.name);
    const ids = Object.keys(updates);
    if (!ids.length) {
      // Separate consecutive style selections even when the first one needed no text copy.
      if (before.appearance !== appearance) actions.__unstableMarkLastChangeAsPersistent();
      return;
    }
    registry.batch(() => {
      actions.__unstableMarkNextChangeAsNotPersistent();
      actions.updateBlockAttributes(ids, updates, { uniqueByBlock: true });
    });
  }, [registry, clientId, cardIds, appearance]);

  return cardIds;
}
