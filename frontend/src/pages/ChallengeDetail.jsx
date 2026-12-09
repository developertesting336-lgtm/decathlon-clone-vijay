import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FiArrowLeft, FiAward, FiCheckCircle, FiPlus, FiUsers } from "react-icons/fi";
import toast from "react-hot-toast";
import Navbar from "../components/Navbar";
import CategoryNav from "../components/pageSections/CategoryNav/CategoryNav";
import Footer from "../components/pageSections/Footer/Footer";
import LoadingSpinner from "../components/common/LoadingSpinner";
import api from "../api/axios";
import "../styles/ChallengeDetail.css";

const resolveImageUrl = (image) => {
  if (!image) return "";
  if (image.startsWith("http")) return image;
  const base = (api.defaults.baseURL || "").replace(/\/api\/?$/, "");
  return `${base}/${image.replace(/^\/+/, "")}`;
};

const ChallengeDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [logging, setLogging] = useState(false);
  const [logValue, setLogValue] = useState("");
  const [logNote, setLogNote] = useState("");

  const isLoggedIn = Boolean(localStorage.getItem("token"));

  const loadChallenge = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(`/challenges/${encodeURIComponent(id)}`);
      setData(res.data);
    } catch (error) {
      toast.error(error.response?.data?.message || "Challenge not found");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadChallenge();
  }, [loadChallenge]);

  const handleJoin = async () => {
    if (!isLoggedIn) {
      navigate("/login");
      return;
    }
    try {
      setJoining(true);
      await api.post(`/challenges/${data.challenge._id}/join`);
      toast.success("Joined challenge! Start logging your workouts.");
      await loadChallenge();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to join challenge");
    } finally {
      setJoining(false);
    }
  };

  const handleLogSubmit = async (e) => {
    e.preventDefault();
    if (!isLoggedIn) {
      navigate("/login");
      return;
    }
    const val = Number(logValue);
    if (!Number.isFinite(val) || val <= 0) {
      toast.error("Enter a positive activity value");
      return;
    }

    try {
      setLogging(true);
      const res = await api.post(`/challenges/${data.challenge._id}/log`, {
        value: val,
        note: logNote.trim(),
      });
      if (res.data?.pointsAwarded > 0) {
        toast.success(
          `Challenge completed! +${res.data.pointsAwarded} loyalty points awarded!`
        );
      } else {
        toast.success("Activity logged!");
      }
      setLogValue("");
      setLogNote("");
      await loadChallenge();
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to log activity");
    } finally {
      setLogging(false);
    }
  };

  if (loading) {
    return (
      <div className="chd-page">
        <Navbar />
        <CategoryNav />
        <LoadingSpinner />
        <Footer />
      </div>
    );
  }

  if (!data?.challenge) {
    return (
      <div className="chd-page">
        <Navbar />
        <CategoryNav />
        <div className="chd-error">
          <h2>Challenge not found</h2>
          <Link to="/community" className="chd-back">
            <FiArrowLeft /> Back to Sports Community
          </Link>
        </div>
        <Footer />
      </div>
    );
  }

  const { challenge, leaderboard = [], userParticipation, userRank } = data;
  const progress = Number(userParticipation?.progressValue || 0);
  const pct = Math.min(
    100,
    Math.round((progress / Math.max(1, challenge.targetValue)) * 100)
  );

  return (
    <div className="chd-page">
      <Navbar />
      <CategoryNav />

      <header
        className="chd-hero"
        style={
          challenge.bannerImage
            ? {
                backgroundImage: `linear-gradient(95deg, rgba(15,23,42,0.85) 0%, rgba(15,23,42,0.5) 100%), url(${resolveImageUrl(
                  challenge.bannerImage
                )})`,
              }
            : undefined
        }
      >
        <div className="chd-hero-inner">
          <Link to="/community" className="chd-back-light">
            <FiArrowLeft /> Sports Community
          </Link>

          <div className="chd-hero-pills">
            <span>{challenge.sport}</span>
            <span className={`chd-status ${challenge.status}`}>
              {challenge.status}
            </span>
            <span>
              <FiAward /> +{challenge.rewardPoints} pts
            </span>
            <span>
              <FiUsers /> {challenge.participantCount || 0} participants
            </span>
          </div>

          <h1>{challenge.title}</h1>
          <p>{challenge.description}</p>
          <div className="chd-goal-line">
            Goal: <strong>{challenge.targetValue} {challenge.metricUnit}</strong>{" "}
            • {new Date(challenge.startDate).toLocaleDateString()} –{" "}
            {new Date(challenge.endDate).toLocaleDateString()}
          </div>
        </div>
      </header>

      <main className="chd-container">
        <div className="chd-grid">
          {/* LEFT: PROGRESS & LOGGING */}
          <section className="chd-card">
            <h2>Your Progress</h2>

            {!userParticipation ? (
              <div className="chd-join-box">
                <p>
                  Join this {challenge.sport} challenge to track your{" "}
                  {challenge.metricUnit} and earn{" "}
                  <strong>+{challenge.rewardPoints} loyalty points</strong>.
                </p>
                <button
                  type="button"
                  className="chd-primary-btn"
                  disabled={joining || challenge.status === "completed"}
                  onClick={handleJoin}
                >
                  {challenge.status === "completed"
                    ? "Challenge Ended"
                    : joining
                      ? "Joining..."
                      : isLoggedIn
                        ? "Join Challenge"
                        : "Sign In to Join"}
                </button>
              </div>
            ) : (
              <>
                <div className="chd-progress-summary">
                  <div>
                    <strong>
                      {progress} / {challenge.targetValue} {challenge.metricUnit}
                    </strong>
                    <span> ({pct}%)</span>
                  </div>
                  {userRank && (
                    <span className="chd-rank-pill">Your Rank: #{userRank}</span>
                  )}
                </div>

                <div className="chd-progress-bar">
                  <div style={{ width: `${pct}%` }} />
                </div>

                {userParticipation.completed && (
                  <div className="chd-completed-banner">
                    <FiCheckCircle /> Completed! Badge:{" "}
                    <strong>
                      {challenge.badgeName || `${challenge.sport} Finisher`}
                    </strong>
                  </div>
                )}

                {challenge.status === "active" && (
                  <form className="chd-log-form" onSubmit={handleLogSubmit}>
                    <h3>Log Activity</h3>
                    <div className="chd-log-inputs">
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        required
                        placeholder={`Amount (${challenge.metricUnit})`}
                        value={logValue}
                        onChange={(e) => setLogValue(e.target.value)}
                      />
                      <input
                        type="text"
                        maxLength={200}
                        placeholder="Optional note (e.g. Morning 5K)"
                        value={logNote}
                        onChange={(e) => setLogNote(e.target.value)}
                      />
                      <button
                        type="submit"
                        className="chd-primary-btn"
                        disabled={logging}
                      >
                        <FiPlus /> {logging ? "Saving..." : "Log"}
                      </button>
                    </div>
                  </form>
                )}

                {Array.isArray(userParticipation.logs) &&
                  userParticipation.logs.length > 0 && (
                    <div className="chd-logs-list">
                      <h3>Recent Logs</h3>
                      <ul>
                        {[...userParticipation.logs]
                          .reverse()
                          .slice(0, 8)
                          .map((l) => (
                            <li key={l._id}>
                              <strong>
                                +{l.value} {challenge.metricUnit}
                              </strong>
                              <span>{l.note || "Workout logged"}</span>
                              <time>
                                {new Date(l.loggedAt).toLocaleDateString()}
                              </time>
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}
              </>
            )}
          </section>

          {/* RIGHT: CHALLENGE LEADERBOARD */}
          <section className="chd-card">
            <h2>Challenge Leaderboard</h2>
            {leaderboard.length === 0 ? (
              <div className="chd-empty">
                No participants yet. Be the first to join!
              </div>
            ) : (
              <table className="chd-lb-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Athlete</th>
                    <th>Progress</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((row) => (
                    <tr key={row.userId}>
                      <td>
                        <strong>#{row.rank}</strong>
                      </td>
                      <td>
                        <div>{row.name}</div>
                        <small>{row.loyaltyTier || "Bronze"} Tier</small>
                      </td>
                      <td>
                        <strong>
                          {row.progressValue} {challenge.metricUnit}
                        </strong>
                        {row.completed && (
                          <span className="chd-done-tag">Done</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default ChallengeDetail;
