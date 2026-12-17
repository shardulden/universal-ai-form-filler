export const sections = {
  Personal: {
    fullName: "Full name",
    firstName: "First name",
    lastName: "Last name",
    birth: "Date of birth",
    gender: "Gender",
  },
  Contact: {
    email: "Email",
    phone: "Phone number",
    address: "Street address",
    city: "City",
    state: "State",
    postal: "Postal code",
    country: "Country",
  },
  Education: {
    school: "School",
    college: "College",
    university: "University",
    course: "Course",
    degree: "Degree",
    year: "Graduation year",
    academic: "Academic details",
  },
  Professional: {
    skills: "Skills",
    certifications: "Certifications",
    projects: "Projects",
    experience: "Experience",
    position: "Current position",
    portfolio: "Portfolio URL",
    linkedin: "LinkedIn URL",
    github: "GitHub URL",
  },
};
export const labels = Object.assign({}, ...Object.values(sections));
export const types = {
  birth: "date",
  year: "number",
  phone: "tel",
  email: "email",
  linkedin: "url",
  github: "url",
  portfolio: "url",
};
