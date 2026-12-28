export interface Experience {
  id: string;
  title: string;
  organization: string;
  location: string;
  period: string;
  bullets: string[];
}

export const experiences: Experience[] = [
  {
    id: "data-annotation-intern",
    title: "Data Annotation Intern",
    organization: "Tao Digital Solutions | Student Tribe",
    location: "Hyderabad",
    period: "March 2026",
    bullets: [
      "Processed and accurately labeled over 4,900 data points (averaging 350 per day) over a two-week period, structuring critical datasets to improve the training efficiency of machine learning models.",
      "Executed rigorous quality assurance checks on an average of 350 daily data inputs, ensuring clean data pipelines for downstream AI processing.",
    ],
  },
  {
    id: "web-development-intern",
    title: "Web Development Intern",
    organization: "Alcronix",
    location: "Remote",
    period: "July 2025 – September 2025",
    bullets: [
      "Assisted in building and optimizing web interfaces using HTML, CSS, JavaScript.",
      "Collaborated remotely to troubleshoot bugs, refine user interface components, and ensure responsive design.",
    ],
  },
];

export const hackathons = [
  {
    name: "PromptWars \u00d7 InTheLoop",
    organizer: "Hack2skill",
    venue: "ACE Engineering College",
    description: "I built NEXUS AI, a career planning app. Its Career Digital Twin updates a student\u2019s learning plan as their goals, skills or available time change.",
    tech: ["Gemini", "NVIDIA Nemotron", "Firebase", "React", "TypeScript"],
  },
  {
    name: "Build Beyond Limits 2.0",
    organizer: "React Hyderabad \u00b7 Valkey",
    venue: "Amazon Campus",
    description: "My team built tools and memory for Strands AI agents. We used Valkey to keep context across the steps of an autonomous workflow.",
    tech: ["Strands Agents", "Valkey", "Agent memory"],
  },
  {
    name: "Buildathon",
    organizer: "Masters\u2019 Union \u00b7 React Hyderabad",
    venue: "Thoughtworks",
    description: "I worked with fellow developers on React interfaces and explored how the MERN stack connects the frontend to a Node.js backend.",
    tech: ["MongoDB", "Express", "React", "Node.js"],
  },
];
