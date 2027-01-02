
export const TEAMS = [
  // SENIOREN
  { id: "1", name: "VV Zwaagwesteinde 1", group: "Senioren" },
  { id: "2", name: "VV Zwaagwesteinde 2", group: "Senioren" },
  { id: "3", name: "VV Zwaagwesteinde 3", group: "Senioren" },
  { id: "4", name: "VV Zwaagwesteinde 4", group: "Senioren" },
  { id: "vr-18-plus-1", name: "VV Zwaagwesteinde VR 18+ 1", group: "Senioren" },
  { id: "35-plus-1", name: "VV Zwaagwesteinde 35+ 1", group: "Senioren" },
  { id: "45-plus-1", name: "VV Zwaagwesteinde 45+1", group: "Senioren" },

  // JEUGD
  { id: "mo20-1", name: "VV Zwaagwesteinde MO20-1", group: "Jeugd" },
  { id: "o19-1", name: "VV Zwaagwesteinde O19-1", group: "Jeugd" },
  { id: "o17-1", name: "VV Zwaagwesteinde O17-1", group: "Jeugd" },
  { id: "o17-2", name: "VV Zwaagwesteinde O17-2", group: "Jeugd" },
  { id: "mo17-1", name: "VV Zwaagwesteinde MO17-1", group: "Jeugd" },
  { id: "o15-1", name: "VV Zwaagwesteinde O15-1", group: "Jeugd" },
  { id: "o15-2", name: "VV Zwaagwesteinde O15-2", group: "Jeugd" },
  { id: "mo15-1-9-tal", name: "VV Zwaagwesteinde MO15-1 (9-tal)", group: "Jeugd" },
  { id: "o13-1", name: "VV Zwaagwesteinde O13-1", group: "Jeugd" },
  { id: "o13-2", name: "VV Zwaagwesteinde O13-2", group: "Jeugd" },
  { id: "o12-1", name: "VV Zwaagwesteinde O12-1", group: "Jeugd" },
  { id: "o11-1", name: "VV Zwaagwesteinde O11-1", group: "Jeugd" },
  { id: "o11-2-jm", name: "VV Zwaagwesteinde O11-2JM", group: "Jeugd" },
  { id: "o10-1", name: "VV Zwaagwesteinde O10-1", group: "Jeugd" },
  { id: "o10-2", name: "VV Zwaagwesteinde O10-2", group: "Jeugd" },
  { id: "o10-3", name: "VV Zwaagwesteinde O10-3", group: "Jeugd" },
  { id: "o8-1", name: "VV Zwaagwesteinde O8-1", group: "Jeugd" },
  { id: "o8-2", name: "VV Zwaagwesteinde O8-2", group: "Jeugd" },

  // FUTSAL
  { id: "o12-1-futsal", name: "VV Zwaagwesteinde O12-1 (Futsal)", group: "Futsal" },
  { id: "o11-2-futsal", name: "VV Zwaagwesteinde O11-2 (Futsal)", group: "Futsal" },
  { id: "o10-1-futsal", name: "VV Zwaagwesteinde O10-1 (Futsal)", group: "Futsal" },
  { id: "o10-2-futsal", name: "VV Zwaagwesteinde O10-2 (Futsal)", group: "Futsal" },
  { id: "o9-1-futsal", name: "VV Zwaagwesteinde O9-1 (Futsal)", group: "Futsal" },
  { id: "o8-1-futsal", name: "VV Zwaagwesteinde O8-1 (Futsal)", group: "Futsal" },
  { id: "o8-2-futsal", name: "VV Zwaagwesteinde O8-2 (Futsal)", group: "Futsal" }
];

export const TEAM_GROUPS = ["Senioren", "Jeugd", "Futsal"];

export function getTeamById(id) {
  return TEAMS.find(team => team.id === id) || null;
}

export function getTeamsByGroup(group) {
  return TEAMS.filter(team => team.group === group);
}
