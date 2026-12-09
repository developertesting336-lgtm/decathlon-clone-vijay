import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./SportsCategories.css";
import api from "../../../api/axios";

const SportsCategories = () => {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const res = await api.get("/categories");

        const list = res.data?.categories || [];

        const filteredCategories = list.filter(
          (category) =>
            category.isActive === true &&
            category.image &&
            String(category.subcategory || "")
              .trim()
              .toLowerCase() === "sports categories",
        );

        setCategories(filteredCategories);
      } catch (error) {
        console.error("Sports Categories Error:", error);
        setCategories([]);
      }
    };

    fetchCategories();
  }, []);

  const getImageUrl = (image) => {
    if (!image) return null;

    if (image.startsWith("http")) {
      return image;
    }

    const backendUrl = (api.defaults.baseURL || "").replace(/\/api\/?$/, "");

    return `${backendUrl}/${image.replace(/^\/+/, "")}`;
  };

  const slugifySport = (value = "") =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  const handleClick = (category) => {
    if (!category) return;
    const slug = slugifySport(category.slug || category.name || "");
    if (slug) {
      navigate(`/sport/${encodeURIComponent(slug)}`);
      return;
    }
    const target = category.name || category._id;
    if (!target) return;

    navigate(`/category/${encodeURIComponent(target)}`, {
      state: {
        categoryId: category._id,
        categoryName: category.name,
        subcategory: category.subcategory || "",
      },
    });
  };

  if (!categories.length) {
    return null;
  }

  return (
    <section className="sports-categories">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "12px",
        }}
      >
        <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700 }}>
          Shop by Sport
        </h2>
        <button
          type="button"
          onClick={() => navigate("/sports")}
          style={{
            border: "none",
            background: "transparent",
            color: "#3643ba",
            fontWeight: 700,
            cursor: "pointer",
            fontSize: "0.92rem",
          }}
        >
          View All Sports →
        </button>
      </div>
      <div className="sports-categories-list">
        {categories.map((category) => (
          <div
            key={category._id}
            className="sports-category-card"
            onClick={() => handleClick(category)}
          >
            <div className="sports-category-image-box">
              <img
                src={getImageUrl(category.image)}
                alt={category.name}
                loading="lazy"
              />
            </div>

            {/* <p className="sports-category-name">{category.name}</p> */}
          </div>
        ))}
      </div>
    </section>
  );
};

export default SportsCategories;
