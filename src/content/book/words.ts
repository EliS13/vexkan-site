export interface Word {
  word: string;
  meaning: string;
}

/** The book's word list, in the book's words. */
export const WORDS: Word[] = [
  { word: "Alliance", meaning: "Two teams working together in a match." },
  { word: "Autonomous", meaning: "A routine controlled by the program rather than the driver." },
  { word: "C-channel", meaning: "A long metal beam used to build most V5 frames." },
  { word: "Compression", meaning: "How tightly rollers and guides squeeze an object." },
  { word: "Differential", meaning: "A set of gears that splits one motor’s power between two outputs." },
  { word: "Drivetrain", meaning: "The wheels, shafts and motors that move the robot." },
  { word: "Gear ratio", meaning: "A relationship between gears that changes speed and available turning effort." },
  { word: "Hard stop", meaning: "A physical limit that prevents a part from moving farther." },
  { word: "Hood", meaning: "The cover that guides a game object on its way out of the robot." },
  { word: "IMU", meaning: "A sensor that can help a robot estimate which way it is facing." },
  { word: "Intake / outtake", meaning: "What brings an object in / what sends it back out so you can score." },
  { word: "Odometry", meaning: "Estimating position from measurements such as wheel travel." },
  { word: "Omni wheel", meaning: "A wheel with small rollers, so it can also slide sideways." },
  { word: "PID", meaning: "Feedback control that uses measured error, how much has built up and how quickly it changes." },
  { word: "PTO", meaning: "Power take-off. It sends shared motor power to different jobs." },
  { word: "Robot Skills", meaning: "A separate challenge with Driving Skills and Programming Skills." },
  { word: "Strategist", meaning: "A teammate who watches the field and helps with quick decisions." },
  { word: "Torque", meaning: "Turning effort. More torque can turn something harder to move." },
  { word: "Traction wheel", meaning: "A grippy wheel that resists being pushed sideways." },
];

/** Every typed word has to appear somewhere in the entry, in any order. */
export function searchWords(query: string, words: Word[] = WORDS): Word[] {
  const parts = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = words.filter((w) => {
    const text = `${w.word} ${w.meaning}`.toLowerCase().replaceAll("’", "'");
    return parts.every((p) => text.includes(p.replaceAll("’", "'")));
  });
  /* Someone typing "PTO" wants PTO first, not a meaning that mentions it. */
  const q = parts.join(" ");
  return q
    ? [...hits].sort(
        (a, b) => Number(b.word.toLowerCase().startsWith(q)) - Number(a.word.toLowerCase().startsWith(q))
      )
    : hits;
}
