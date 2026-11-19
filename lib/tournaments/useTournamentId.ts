"use client";
import { useSearchParams } from "next/navigation";
import { parseTournamentId } from "./url";

export function useTournamentId() {
  return parseTournamentId(useSearchParams());
}
