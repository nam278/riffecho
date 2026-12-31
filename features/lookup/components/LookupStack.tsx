import type { LookupAnchor } from '@/lib/lookup';
import { type LookupCard as LookupCardNode } from '@/lib/lookup-stack';

import { LookupCard } from './LookupCard';

type LookupStackProps = {
  cards: LookupCardNode[];
  /** Shadow root holding the stack on page surfaces, so nested scrolls track. */
  scrollRoot?: EventTarget | null;
  onOpen: (id: string) => void;
  onRetry: (id: string) => void;
  onClose: (id: string) => void;
  onSubmitQuery: (id: string, text: string, anchor: LookupAnchor) => void;
};

/** The panel and the page show the whole chain; X closes a card + its children. */
export function LookupStack({
  cards,
  scrollRoot = null,
  onOpen,
  onRetry,
  onClose,
  onSubmitQuery,
}: LookupStackProps) {
  return (
    <>
      {cards.map((card, index) => (
        <LookupCard
          card={card}
          depth={index}
          key={card.id}
          onClose={onClose}
          onOpen={onOpen}
          onRetry={onRetry}
          onSubmitQuery={onSubmitQuery}
          scrollRoot={scrollRoot}
        />
      ))}
    </>
  );
}
