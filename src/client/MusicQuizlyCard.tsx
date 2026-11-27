import { ExternalLink, Music2 } from "lucide-react";
import { GameArt } from "./GameArt";

export function MusicQuizlyCard() {
  return (
    <a
      className="game-card playable external-game-card"
      href="https://www.musicquizly.com/"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Play MusicQuizly (opens in a new tab)"
    >
      <div className="cover-wrap">
        <GameArt id="musicquizly" accent="#b7c8e8" />
        <span className="external-game-badge">OPENS IN A NEW TAB</span>
      </div>
      <div className="game-card-copy">
        <div className="game-kind">EXTERNAL PARTY GAME</div>
        <h3>MusicQuizly</h3>
        <p>
          Know the hit? Name that song. Pick a playlist and challenge the room.
        </p>
        <p className="external-game-note">
          Create a MusicQuizly room and share its code. Its players and scores
          stay there; your Gathering room stays open here.
        </p>
        <div className="card-bottom">
          <span>
            <Music2 size={13} /> Guess the song with friends
          </span>
          <span className="round-arrow">
            <ExternalLink size={18} />
          </span>
        </div>
      </div>
    </a>
  );
}
