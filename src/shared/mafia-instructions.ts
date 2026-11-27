const instructions: Record<string, string> = {
  intro:
    "Everyone, privately check your assigned role. Keep it secret. The app will call each role when it is time to act.",
  night: "Everyone, close your eyes and wait for your role to be called.",
  mafia:
    "Mafia, look at your screen and choose your target. Everyone else, keep your eyes closed.",
  doctor:
    "Doctor, look at your screen and choose someone to protect. Everyone else, keep your eyes closed.",
  detective:
    "Detective, look at your screen and choose someone to investigate. Everyone else, keep your eyes closed.",
  dawn: "Everyone, open your eyes. Look at the shared screen for the night’s result.",
  discussion:
    "Everyone may discuss. Share your suspicions without showing your private role card.",
  vote: "Everyone still in the game, look at your screen and cast your vote.",
  "day-result":
    "The votes are counted. Look at the shared screen for the result.",
  "village-win": "The village wins. Everyone may reveal their role.",
  "mafia-win": "The Mafia wins. Everyone may reveal their role.",
  tie: "No one is eliminated. The village will face another night.",
};
export function mafiaInstruction(cue: string) {
  return instructions[cue] ?? "";
}
