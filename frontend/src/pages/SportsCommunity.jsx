import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FiAward, FiCalendar, FiTrendingUp, FiUsers } from "react-icons/fi";
import Navbar from "../components/Navbar";
import CategoryNav from "../components/pageSections/CategoryNav/CategoryNav";
import Footer from "../components/pageSections/Footer/Footer";
import LoadingSpinner from "../components/common/LoadingSpinner";
import api from "../api/axios";
import "../styles/SportsCommunity.css";

const resolveImageUrl = (image) => {
  if (!image) return "";
  if (image.startsWith("http")) return image;
  const base = (api.defaults.baseURL || "").replace(/\/api\/?$/, "");
  return `${base}/${image.replace(/^\/+/, "")}`;
};

const SportsCommunity = () => {
  const [activeTab, setActiveTab] = useState("challenges");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sportFilter, setSportFilter] = useState("all");

  const [challenges, setChallenges] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [mySummary, setMySummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const isLoggedIn = Boolean(localStorage.getItem("token"));

  useEffect(() => {
    const loadCommunity = async () => {
      try {
        setLoading(true);
        const requests = [
          api.get("/challenges"),
          api.get("/challenges/leaderboard/global?limit=25"),
        ];
        if (isLoggedIn) {
          requests.push(
            api.get("/challenges/my/summary").catch(() => ({ data: null }))
          );
        }

        const [chRes, lbRes, sumRes] = await Promise.all(requests);
        setChallenges(chRes.data?.challenges || []);
        setLeaderboard(lbRes.data?.leaderboard || []);
        if (sumRes?.data?.summary) {
          setMySummary(sumRes.data.summary);
        }
      } catch (error) {
        console.error("SportsCommunity load error:", error);
      } finally {
        setLoading(false);
      }
    };

    loadCommunity();
  }, [isLoggedIn]);

  const sportsList = useMemo(() => {
    const set = new Set(challenges.map((c) => c.sport).filter(Boolean));
    return ["all", ...Array.from(set).sort()];
  }, [challenges]);

  const filteredChallenges = useMemo(() => {
    return challenges.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (
        sportFilter !== "all" &&
        (c.sport || "").toLowerCase() !== sportFilter.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [challenges, statusFilter, sportFilter]);

  return (
    <div className="sc-page">
      <Navbar />
      <CategoryNav />

      <header className="sc-hero">
        <div className="sc-hero-inner">
          <div>
            <span className="sc-hero-pill">Sports Community</span>
            <h1>Fitness Challenges & Leaderboards</h1>
            <p>
              Join monthly sport challenges, log your workouts, climb the
              community leaderboard, and earn Decathlon loyalty points.
            </p>
          </div>

          {mySummary ? (
            <div className="sc-my-stats">
              <div className="sc-stat-box">
                <strong>{mySummary.joinedCount}</strong>
                <span>Joined</span>
              </div>
              <div className="sc-stat-box">
                <strong>{mySummary.completedCount}</strong>
                <span>Completed</span>
              </div>
              <div className="sc-stat-box">
                <strong>{mySummary.totalLogs}</strong>
                <span>Workouts Logged</span>
              </div>
            </div>
          ) : (
            <Link to="/login" className="sc-login-cta">
              Sign In to Join Challenges
            </Link>
          )}
        </div>
      </header>

      <main className="sc-container">
        {mySummary?.badges?.length > 0 && (
          <section className="sc-badges-strip">
            <span className="sc-badges-title">
              <FiAward /> Earned Badges:
            </span>
            {mySummary.badges.map((b) => (
              <span key={b.challengeId} className="sc-badge-chip">
                {b.badgeName} (+{b.rewardPoints} pts)
              </span>
            ))}
          </section>
        )}

        <div className="sc-tabs-bar">
          <div className="sc-tabs">
            <button
              type="button"
              className={`sc-tab ${activeTab === "challenges" ? "active" : ""}`}
              onClick={() => setActiveTab("challenges")}
            >
              Challenges ({filteredChallenges.length})
            </button>
            <button
              type="button"
              className={`sc-tab ${activeTab === "leaderboard" ? "active" : ""}`}
              onClick={() => setActiveTab("leaderboard")}
            >
              <FiTrendingUp /> Global Leaderboard
            </button>
          </div>

          {activeTab === "challenges" && (
            <div className="sc-filters">
              <div className="sc-status-pills">
                {["all", "active", "upcoming", "completed"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`sc-pill ${statusFilter === st ? "active" : ""}`}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st === "all" ? "All" : st}
                  </button>
                ))}
              </div>

              <select
                value={sportFilter}
                onChange={(e) => setSportFilter(e.target.value)}
                aria-label="Filter challenges by sport"
              >
                {sportsList.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp === "all" ? "All Sports" : sp}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {loading ? (
          <LoadingSpinner />
        ) : activeTab === "challenges" ? (
          filteredChallenges.length === 0 ? (
            <div className="sc-empty">
              No challenges match the selected filters right now.
            </div>
          ) : (
            <div className="sc-challenges-grid">
              {filteredChallenges.map((ch) => {
                const joined = Boolean(ch.userParticipation?.joined);
                const progress = Number(ch.userParticipation?.progressValue || 0);
                const pct = Math.min(
                  100,
                  Math.round((progress / Math.max(1, ch.targetValue)) * 100)
                );

                return (
                  <Link
                    key={ch._id}
                    to={`/community/challenge/${ch.slug || ch._id}`}
                    className="sc-challenge-card"
                  >
                    <div className="sc-card-media">
                      {ch.bannerImage ? (
                        <img
                          src={resolveImageUrl(ch.bannerImage)}
                          alt={ch.title}
                          loading="lazy"
                        />
                      ) : (
                        <span className="sc-card-fallback">{ch.sport}</span>
                      )}
                      <span className={`sc-status ${ch.status}`}>
                        {ch.status}
                      </span>
                      <span className="sc-reward-pill">
                        +{ch.rewardPoints} pts
                      </span>
                    </div>

                    <div className="sc-card-body">
                      <span className="sc-sport-label">{ch.sport}</span>
                      <h2>{ch.title}</h2>
                      <p>
                        {ch.description ||
                          `Reach ${ch.targetValue} ${ch.metricUnit} to earn ${
                            ch.badgeName || "finisher badge"
                          }.`}
                      </p>

                      <div className="sc-meta">
                        <span>
                          <FiUsers /> {ch.participantCount || 0} joined
                        </span>
                        <span>
                          <FiCalendar /> Ends{" "}
                          {new Date(ch.endDate).toLocaleDateString()}
                        </span>
                      </div>

                      {joined ? (
                        <div className="sc-progress-wrap">
                          <div className="sc-progress-label">
                            <span>
                              {ch.userParticipation.completed
                                ? "Completed!"
                                : "Your progress"}
                            </span>
                            <strong>
                              {progress} / {ch.targetValue} {ch.metricUnit}
                            </strong>
                          </div>
                          <div className="sc-progress-bar">
                            <div style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      ) : (
                        <div className="sc-join-cta">
                          Goal: {ch.targetValue} {ch.metricUnit} → View & Join
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )
        ) : leaderboard.length === 0 ? (
          <div className="sc-empty">
            No leaderboard activity yet. Join a challenge and log your first
            workout!
          </div>
        ) : (
          <div className="sc-leaderboard-card">
            <table className="sc-leaderboard-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Athlete</th>
                  <th>Tier</th>
                  <th>Completed</th>
                  <th>Workouts Logged</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row) => (
                  <tr key={row.userId}>
                    <td className="sc-rank-cell">
                      {row.rank <= 3 ? (
                        <span className={`sc-medal rank-${row.rank}`}>
                          #{row.rank}
                        </span>
                      ) : (
                        `#${row.rank}`
                      )}
                    </td>
                    <td>
                      <strong>{row.name}</strong>
                    </td>
                    <td>
                      <span className="sc-tier-pill">
                        {row.loyaltyTier || "Bronze"}
                      </span>
                    </td>
                    <td>{row.challengesCompleted}</td>
                    <td>{row.totalLogs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default SportsCommunity;
