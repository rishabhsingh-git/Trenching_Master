import { get } from "@/services/api";
import { District } from "@/types/districts";

export async function listDistricts(stateId?: string) {
  return get<District[]>("/districts", {
    params: stateId ? { stateId } : undefined
  });
}

