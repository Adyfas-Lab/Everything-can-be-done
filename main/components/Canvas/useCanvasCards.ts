"use client";

import { useCallback, useState } from "react";
import { INITIAL_CARDS, type CanvasCard, type Point } from "./canvas-types";

export function useCanvasCards(notify: (message: string) => void) {
  const [cards, setCards] = useState<CanvasCard[]>(INITIAL_CARDS);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const addNote = (world: Point) => {
    const id = `note-${Date.now()}`;
    setCards((current) => [
      ...current,
      {
        id,
        kind: "note",
        x: world.x - 110,
        y: world.y - 65,
        title: "Untitled note",
        content: "Write your thoughts here…",
      },
    ]);
    setSelectedId(id);
    notify("Note added — click the text to edit");
  };

  const updateNote = (id: string, content: string) => {
    setCards((current) =>
      current.map((card) => (card.id === id ? { ...card, content } : card)),
    );
  };

  const deleteCard = useCallback((id: string) => {
    setCards((current) => current.filter((card) => card.id !== id));
    setSelectedId((current) => (current === id ? null : current));
  }, []);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    const selected = cards.find((card) => card.id === selectedId);
    if (selected?.kind !== "note") {
      notify("Only notes can be deleted in this prototype");
      return;
    }
    deleteCard(selectedId);
    notify("Note deleted");
  }, [cards, selectedId, notify, deleteCard]);

  return {
    cards,
    setCards,
    selectedId,
    setSelectedId,
    addNote,
    updateNote,
    deleteCard,
    deleteSelected,
  };
}
