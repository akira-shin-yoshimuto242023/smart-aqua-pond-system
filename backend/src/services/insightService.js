const SYMPTOMS = [
  ["lethargy", "Unusual lethargy"],
  ["loss_of_appetite", "Loss of appetite"],
  ["rapid_breathing", "Rapid breathing"],
  ["gasping", "Gasping at the surface"],
  ["flashing", "Flashing or rubbing"],
  ["white_spots", "White spots"],
  ["red_gills", "Red or swollen gills"],
  ["body_sores", "Sores or ulcers"],
  ["cloudy_skin", "Cloudy skin"],
  ["clamped_fins", "Clamped fins"],
  ["upside_down", "Swimming upside down"],
];

const SYMPTOM_IDS = new Set(SYMPTOMS.map(([id]) => id));
const SYMPTOM_LABELS = new Map(SYMPTOMS);

const FISH_PROFILES = [
  {
    species: "Tilapia",
    habitat: "Fresh / brackish",
    minTemperature: 24,
    maxTemperature: 32,
    seasons: ["Wet season", "Dry season"],
    note: "A warm-water option for managed ponds; monitor oxygen during hot weather.",
  },
  {
    species: "Milkfish",
    habitat: "Brackish / marine",
    minTemperature: 25,
    maxTemperature: 32,
    seasons: ["Wet season", "Dry season"],
    note: "Common in warm Philippine ponds; confirm the pond's salinity range.",
  },
  {
    species: "Catfish",
    habitat: "Freshwater",
    minTemperature: 24,
    maxTemperature: 30,
    seasons: ["Wet season", "Dry season"],
    note: "A hardy warm-water fish, but stocking still depends on oxygen and density.",
  },
  {
    species: "Common carp",
    habitat: "Freshwater",
    minTemperature: 20,
    maxTemperature: 30,
    seasons: ["Wet season", "Dry season"],
    note: "Better for mild to warm water; reduce stocking stress during heat spikes.",
  },
  {
    species: "Sea bass",
    habitat: "Marine / brackish",
    minTemperature: 25,
    maxTemperature: 31,
    seasons: ["Wet season", "Dry season"],
    note: "A marine option for warm water; use only where salinity and pond size fit.",
  },
  {
    species: "Grouper",
    habitat: "Marine",
    minTemperature: 25,
    maxTemperature: 30,
    seasons: ["Wet season"],
    note: "A marine option for stable warm water; avoid abrupt temperature changes.",
  },
];

function asNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function getSeason(date = new Date()) {
  const month = date.getMonth();
  return month >= 5 && month <= 10 ? "Wet season" : "Dry season";
}

function getFishRecommendations(reading, date = new Date()) {
  const temperature = asNumber(reading?.temperature);
  const season = getSeason(date);

  const ranked = FISH_PROFILES.map((fish) => {
    const distance = temperature === null
      ? null
      : temperature < fish.minTemperature
        ? fish.minTemperature - temperature
        : temperature > fish.maxTemperature
          ? temperature - fish.maxTemperature
          : 0;
    const seasonMatch = fish.seasons.includes(season);
    const score = distance === null ? 0 : distance + (seasonMatch ? 0 : 0.5);

    let match = "Temperature needed";
    if (distance === 0) match = "Good temperature match";
    else if (distance !== null && distance <= 2) match = "Near preferred range";
    else if (distance !== null) match = "Outside preferred range";

    return {
      species: fish.species,
      habitat: fish.habitat,
      preferredTemperature: `${fish.minTemperature}–${fish.maxTemperature} °C`,
      match,
      note: fish.note,
      score,
    };
  }).sort((a, b) => a.score - b.score);

  return {
    temperatureC: temperature,
    season,
    seasonBasis: "Philippine wet season: June–November; dry season: December–May.",
    recommendations: ranked.slice(0, 3).map(({ score, ...fish }) => fish),
    note: "Temperature guidance only. Confirm salinity, dissolved oxygen, pond size, and local stocking rules before selecting fish.",
  };
}

function analyzeFishHealth({ reading = null, symptoms = [], species = "" } = {}) {
  const selectedSymptoms = [...new Set(symptoms)].filter((symptom) => SYMPTOM_IDS.has(symptom));
  const has = (...values) => values.some((value) => selectedSymptoms.includes(value));
  const waterRisks = [];
  let urgent = false;

  const temperature = asNumber(reading?.temperature);
  const ph = asNumber(reading?.ph_level);
  const ammonia = asNumber(reading?.ammonia_level);

  if (temperature !== null && (temperature < 24 || temperature > 32)) {
    const level = temperature < 18 || temperature > 35 ? "urgent" : "caution";
    urgent = urgent || level === "urgent";
    waterRisks.push({
      parameter: "Temperature",
      value: temperature,
      unit: "°C",
      level,
      message: `${temperature} °C is outside the general 24–32 °C screening range.`,
    });
  }

  if (ph !== null && (ph < 6.5 || ph > 8.5)) {
    const level = ph < 6 || ph > 9 ? "urgent" : "caution";
    urgent = urgent || level === "urgent";
    waterRisks.push({
      parameter: "pH",
      value: ph,
      unit: "pH",
      level,
      message: `${ph} pH is outside the general 6.5–8.5 screening range.`,
    });
  }

  if (ammonia !== null && ammonia > 0.25) {
    const level = ammonia > 1 ? "urgent" : "caution";
    urgent = urgent || level === "urgent";
    waterRisks.push({
      parameter: "Ammonia",
      value: ammonia,
      unit: "mg/L",
      level,
      message: `${ammonia} mg/L needs prompt review; toxicity also depends on pH and temperature.`,
    });
  }

  urgent = urgent || has("gasping", "upside_down");

  const conditions = [];
  const addCondition = (name, matches, advice) => {
    if (matches.length) {
      conditions.push({
        name,
        likelihood: urgent || matches.length > 1 ? "Strong indicators" : "Possible",
        signals: matches.map((signal) => SYMPTOM_LABELS.get(signal) || signal),
        advice,
      });
    }
  };

  addCondition(
    "Water-quality stress",
    [
      ...waterRisks.map((risk) => risk.parameter),
      ...selectedSymptoms.filter((symptom) => ["lethargy", "loss_of_appetite", "rapid_breathing", "cloudy_skin", "clamped_fins"].includes(symptom)),
    ],
    "Check aeration and all water parameters before treating the fish.",
  );

  addCondition(
    "Ammonia or gill irritation",
    [
      ...(ammonia !== null && ammonia > 0.25 ? ["Elevated ammonia"] : []),
      ...selectedSymptoms.filter((symptom) => ["gasping", "rapid_breathing", "red_gills"].includes(symptom)),
    ],
    "Increase aeration, stop feeding temporarily, and confirm ammonia, nitrite, pH, and dissolved oxygen.",
  );

  addCondition(
    "White spot disease (Ich)",
    selectedSymptoms.filter((symptom) => ["white_spots", "flashing"].includes(symptom)),
    "Isolate affected fish and confirm the diagnosis before starting temperature or medication treatment.",
  );

  addCondition(
    "Bacterial fin or skin infection",
    selectedSymptoms.filter((symptom) => ["body_sores", "red_gills", "clamped_fins"].includes(symptom)),
    "Inspect the skin and fins, improve water conditions, and seek advice before antibiotics.",
  );

  addCondition(
    "External parasites",
    selectedSymptoms.filter((symptom) => ["flashing", "white_spots"].includes(symptom)),
    "Inspect the fish and pond; avoid adding chemicals until the cause is confirmed.",
  );

  addCondition(
    "Swim bladder or internal illness",
    selectedSymptoms.filter((symptom) => symptom === "upside_down"),
    "Isolate the fish and obtain a fish-health assessment; water quality must also be checked.",
  );

  const risk = urgent ? "Urgent" : conditions.length ? "Elevated" : reading ? "Low" : "Unknown";
  const actions = [
    "Test pH, temperature, ammonia, nitrite, and dissolved oxygen.",
  ];

  if (waterRisks.length) {
    actions.push("Improve aeration and plan a gradual, dechlorinated partial water change after confirming the cause.");
  }
  if (selectedSymptoms.length) {
    actions.push("Move affected fish to a well-aerated isolation tank and inspect their gills, skin, and fins.");
  }
  if (risk === "Urgent") {
    actions.push("Act promptly and contact an aquaculture specialist or veterinarian if fish continue gasping or losing balance.");
  } else {
    actions.push("Monitor the fish closely and consult an aquaculture specialist if symptoms persist or spread.");
  }
  actions.push("Do not add medication or salt based only on this screening.");

  return {
    analysisType: "rule-based-screening",
    risk,
    species: String(species || "").trim().slice(0, 80),
    symptoms: selectedSymptoms.map((symptom) => SYMPTOM_LABELS.get(symptom)),
    readingTimestamp: reading?.timestamp || null,
    waterRisks,
    conditions: conditions.slice(0, 3),
    actions,
    summary: risk === "Urgent"
      ? "Urgent signs or unsafe water readings were detected. Act now and confirm the cause."
      : conditions.length
        ? "The selected signs match conditions that need closer observation and water testing."
        : reading
          ? "No strong warning signs were found from the available readings and selected symptoms."
          : "No sensor reading is available. Add symptoms or save a sensor reading for a better screening.",
    disclaimer: "This is rule-based guidance, not a medical diagnosis or a trained image-analysis model.",
  };
}

module.exports = {
  SYMPTOMS,
  getSeason,
  getFishRecommendations,
  analyzeFishHealth,
};
