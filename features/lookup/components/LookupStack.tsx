import type { LookupAnchor, LookupResult } from '@/lib/lookup';
import { type LookupCard as LookupCardNode } from '@/lib/lookup-stack';

import { LookupCard } from './LookupCard';

type LookupStackProps = {
  cards: LookupCardNode[];
  onOpen: (id: string) => void;
  onRetry: (id: string) => void;
  onClose: (id: string) => void;
  onSubmitQuery: (id: string, text: string, anchor: LookupAnchor) => void;
  /** Example-sentence translation under each definition example. */
  onTranslateSentence?: (text: string) => Promise<LookupResult>;
};

/** The panel and the page show the whole chain; X closes a card + its children. */
export function LookupStack({
  cards,
  onOpen,
  onRetry,
  onClose,
  onSubmitQuery,
  onTranslateSentence,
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
          translateSentence={onTranslateSentence}
        />
      ))}
    </>
  );
}
