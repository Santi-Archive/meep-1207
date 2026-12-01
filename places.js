// ─────────────────────────────────────────────────────────────
//  Easiest way to change this: use the Edit button on the site.
//  You can also edit this file by hand. Saving from the site
//  rewrites it in a tidy format (these comments won't survive).
// ─────────────────────────────────────────────────────────────

window.STORY = {
  repo: "Santi-Archive/meep-1207", // the GitHub repo that edits are saved to
  title: "Our Map",
  names: "You & Me",          // shown above the title
  since: "2024-02-14",        // the day it all started (used for "days together")
  mapStyle: "Soft",           // "Soft", "Colorful" or "Bright"
};

// Categories: change labels, colors, or add your own.
window.CATEGORIES = {
  first: { label: "Firsts",     color: "#d6455d" },
  date:  { label: "Dates",      color: "#e8798b" },
  trip:  { label: "Trips",      color: "#4f7cac" },
  food:  { label: "Food",       color: "#e09a3e" },
  home:  { label: "Home",       color: "#6a9e6f" },
};

// coords are [longitude, latitude]. Order doesn't matter: the site sorts by date.
// date can be "YYYY-MM-DD" or just "YYYY-MM".
// photo is optional: put images in a /photos folder and write "photos/name.jpg".
window.PLACES = [
  {
    title: "Where we first met",
    date: "2024-02-14",
    category: "first",
    city: "New York",
    coords: [-73.9857, 40.7484],
    note: "Example place: replace it with your own memory.",
    // photo: "photos/first-meet.jpg",
  },
  {
    title: "First real date",
    date: "2024-02-24",
    category: "date",
    city: "New York",
    coords: [-73.9654, 40.7829],
    note: "A long walk through the park. Write whatever you want to remember here.",
  },
  {
    title: "Our coffee spot",
    date: "2024-03-09",
    category: "food",
    city: "New York",
    coords: [-73.9897, 40.7359],
    note: "Example place.",
  },
  {
    title: "Walking the bridge at sunset",
    date: "2024-05-18",
    category: "date",
    city: "New York",
    coords: [-73.9969, 40.7061],
    note: "Example place.",
  },
  {
    title: "First trip together",
    date: "2024-08-03",
    category: "trip",
    city: "Montauk",
    coords: [-71.9545, 41.0359],
    note: "Example place.",
  },
  {
    title: "Our first apartment",
    date: "2025-01",
    category: "home",
    city: "Brooklyn",
    coords: [-73.9442, 40.6782],
    note: "Example place.",
  },
];
