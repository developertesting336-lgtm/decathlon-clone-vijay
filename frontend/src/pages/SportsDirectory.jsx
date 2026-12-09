import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FiSearch, FiArrowRight } from "react-icons/fi";
import Navbar from "../components/Navbar";
import CategoryNav from "../components/pageSections/CategoryNav/CategoryNav";
import Footer from "../components/pageSections/Footer/Footer";
import LoadingSpinner from "../components/common/LoadingSpinner";
import api from "../api/axios";
import "../styles/SportsDirectory.css";

const resolveImageUrl = (image) => {
  if (!image) return "";
  if (image.startsWith("http")) return image;
  const base = (api.defaults.baseURL || "").replace(/\/api\/?$/, "");
  return `${base}/${image.replace(/^\/+/, "")}`;
};

const SportsDirectory = () => {
  const [sports, setSports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const loadSports = async () => {
      try {
        setLoading(true);
        const res = await api.get("/sports");
        setSports(res.data?.sports || []);
      } catch (error) {
        console.error("Failed to load sports directory:", error);
        setSports([]);
      } finally {
        setLoading(false);
      }
    };
    loadSports();
  }, []);

  const filteredSports = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sports;
    return sports.filter(
      (s) =>
        (s.name || "").toLowerCase().includes(q) ||
        (s.tagline || "").toLowerCase().includes(q)
    );
  }, [sports, query]);

  return (
    <div className="sports-dir-page">
      <Navbar />
      <CategoryNav />

      <section className="sports-dir-hero">
        <div className="sports-dir-hero-inner">
          <h1>Shop by Sport</h1>
          <p>
            Dedicated gear hubs, expert buying guides, and curated equipment for
            every discipline.
          </p>

          <div className="sports-dir-search">
            <FiSearch />
            <input
              type="text"
              placeholder="Search a sport (e.g. Football, Running, Cycling)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </section>

      <main className="sports-dir-container">
        {loading ? (
          <LoadingSpinner />
        ) : filteredSports.length === 0 ? (
          <div className="sports-dir-empty">
            No sports matched "{query}". Try another search term.
          </div>
        ) : (
          <div className="sports-dir-grid">
            {filteredSports.map((sport) => (
              <Link
                key={sport._id || sport.slug}
                to={`/sport/${sport.slug}`}
                className="sports-dir-card"
              >
                <div
                  className="sports-dir-card-media"
                  style={{ backgroundColor: sport.accentColor || "#3643ba" }}
                >
                  {sport.heroImage ? (
                    <img
                      src={resolveImageUrl(sport.heroImage)}
                      alt={sport.name}
                      loading="lazy"
                    />
                  ) : (
                    <span className="sports-dir-fallback">{sport.name}</span>
                  )}
                  <span className="sports-dir-count">
                    {sport.productCount || 0} products
                  </span>
                </div>

                <div className="sports-dir-card-body">
                  <h2>{sport.name}</h2>
                  <p>
                    {sport.tagline ||
                      `Explore gear, apparel & accessories for ${sport.name}`}
                  </p>
                  <span className="sports-dir-cta">
                    Explore {sport.name} <FiArrowRight />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default SportsDirectory;
