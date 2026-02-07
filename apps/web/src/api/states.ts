import { get } from "@/services/api";
import { State } from "@/types/states";

export async function listStates() {
  return get<State[]>("/states");
}

