# AI-Powered Resume Shortlisting App

An AI-powered resume screening platform built using the **MERN stack** and a dedicated **Python Flask NLP microservice**. The application automates initial candidate screening by extracting technical skills from resumes and matching them against recruiter-defined job requirements, generating compatibility scores and detailed skill analysis.

## 🚀 Features

- **User Authentication:** Secure registration and login using JWT authentication and bcrypt password hashing.
- **Resume Upload:** Upload resumes in PDF and DOCX formats.
- **Resume Parsing:** Automatically extract textual content from uploaded documents.
- **NLP-Based Skill Extraction:** Identify technical skills, programming languages, frameworks, databases, cloud platforms, and development tools.
- **Intelligent Skill Matching:** Compare extracted resume skills against recruiter-defined job requirements.
- **Compatibility Score:** Calculate a percentage-based match score to evaluate candidate suitability.
- **Matched & Missing Skills:** Display skills that match job requirements and identify missing skills.
- **Interactive Dashboard:** Visualize extracted skills and resume matching results.
- **Microservice Architecture:** Separate Node.js backend and Python Flask NLP service for modular processing.

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React.js |
| Backend | Node.js, Express.js |
| Database | MongoDB |
| AI / NLP | Python, Flask, spaCy, NLTK |
| Document Parsing | PyPDF2, python-docx |
| Authentication | JWT, bcrypt |
| File Storage | Cloudinary |
| API Communication | REST APIs |

## 🏗️ System Architecture

The application follows a microservice-based architecture in which the Node.js backend communicates with a dedicated Python Flask NLP service.

```text
                 React Frontend
                       |
                       |
              Node.js / Express API
                       |
          +------------+------------+
          |                         |
    Authentication             MongoDB
          |                         |
          |                   Store Results
          |
    Resume File Handling
          |
          |
     Python Flask NLP Service
          |
     Resume Text Extraction
          |
      Text Preprocessing
          |
       NLP Analysis
          |
    Technical Skill Extraction
          |
          |
    Extracted Skills Response
          |
          |
     Skill Matching Engine
          |
          |
      Match Percentage
          |
          |
      React Dashboard
```

## ⚙️ How It Works

1. **Authentication:** Users register or log in securely using JWT-based authentication.
2. **Resume Upload:** Users upload their resumes in PDF or DOCX format.
3. **Job Requirements:** Users enter the technical skills required for a particular job role.
4. **Text Extraction:** PyPDF2 or python-docx extracts textual content from the uploaded resume.
5. **Text Preprocessing:** NLTK performs tokenization, stop-word removal, normalization, and text cleaning.
6. **NLP Processing:** spaCy performs linguistic analysis to identify relevant technical skills and entities.
7. **Skill Matching:** The extracted skills are compared against the required job skills.
8. **Score Calculation:** The system calculates the compatibility percentage and identifies matched and missing skills.
9. **Result Visualization:** Results are stored in MongoDB and displayed through the React dashboard.

## 📊 Matching Score Example

Suppose a recruiter specifies 10 required skills and a candidate possesses 7 of them.

**Matching Formula:**

```text
Match Percentage =
(Matched Skills / Total Required Skills) × 100
```

**Example:**

```text
Total Required Skills : 10
Matched Skills        : 7
Missing Skills        : 3

Compatibility Score   : 70%
```

The dashboard provides a detailed breakdown of matched and missing skills to help evaluate candidate suitability.

## 📁 Project Architecture

The project is organized into three primary components:

```text
Resume-Shortlisting-App/
│
├── frontend/              # React application
│
├── backend/               # Node.js and Express API
│   ├── controllers/
│   ├── routes/
│   ├── models/
│   ├── middleware/
│   └── config/
│
├── nlp-service/           # Python Flask NLP microservice
│   ├── app.py
│   ├── requirements.txt
│   └── ...
│
└── README.md
```

## 🔐 Security

- JWT-based authentication and protected API routes.
- bcrypt password hashing.
- Backend file validation.
- Environment variables for sensitive configuration.
- Separation of authentication, business logic, and NLP processing.

## ⚡ Performance

Optimized backend routing, asynchronous API communication, and resume processing workflows resulted in approximately **35% faster processing time** compared with the initial implementation.

## 🔮 Future Enhancements

- Semantic skill matching using advanced NLP models.
- AI-powered candidate ranking.
- Job description parsing and automatic skill extraction.
- Candidate comparison and ranking dashboard.
- Resume recommendations and improvement suggestions.
- Support for additional resume formats.

## 👨‍💻 Project Purpose

This project demonstrates practical implementation of full-stack web development, Natural Language Processing, RESTful API design, microservice architecture, document processing, secure authentication, and asynchronous backend communication.

---

**Built with React, Node.js, Express, MongoDB, Python, and Flask.**