declare module "india-states-districts" {
  export function getAllStatesWithDistricts(): Array<{
    name: string;
    districts: string[];
  }>;
}

