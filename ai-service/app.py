import os
import sys
import base64
import requests
import pdfplumber
import docx
from io import BytesIO
from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
import google.generativeai as genai

# Windows Unicode fix
if sys.stdout.encoding != 'utf-8':
    import codecs
    sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer, 'strict')
if sys.stderr.encoding != 'utf-8':
    import codecs
    sys.stderr = codecs.getwriter('utf-8')(sys.stderr.buffer, 'strict')

# Load environment variables
load_dotenv()

app = Flask(__name__)
CORS(app)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

# Reuse the model
model = None
if GEMINI_API_KEY:
    try:
        # List models to verify connectivity and find available ones
        print("🔍 Checking available Gemini models...")
        model_list = list(genai.list_models())
        available_models = [m.name for m in model_list if 'generateContent' in m.supported_generation_methods]
        print(f"✅ Connection successful. Models supporting generateContent: {available_models}")
        
        if not available_models:
            print("❌ No models found that support generateContent for this key.")
        else:
            # Selection priority: 1.5 flash -> 2.0 flash -> any flash -> 1.5 pro -> first available
            model_name = ""
            for target in ['gemini-1.5-flash', 'gemini-2.0-flash', 'flash', 'gemini-1.5-pro', 'pro']:
                match = next((m for m in available_models if target in m.lower()), None)
                if match:
                    model_name = match
                    break
            
            if not model_name:
                model_name = available_models[0]
                
            print(f"🤖 Initializing model: {model_name}")
            model = genai.GenerativeModel(model_name)
    except Exception as e:
        print(f"❌ Error initializing Gemini model: {e}")
        # Final fallback attempt
        try:
            model = genai.GenerativeModel('gemini-1.5-flash')
        except:
            pass

def extract_text_from_pdf(file_content):
    try:
        pdf_file = BytesIO(file_content)
        text = ""
        with pdfplumber.open(pdf_file) as pdf:
            for page in pdf.pages:
                extracted = page.extract_text()
                if extracted:
                    text += extracted + "\n"
        return text
    except Exception as e:
        print(f"Error extracting PDF: {e}")
        return ""

def extract_text_from_docx(file_content):
    try:
        doc_file = BytesIO(file_content)
        doc = docx.Document(doc_file)
        text = ""
        for paragraph in doc.paragraphs:
            text += paragraph.text + "\n"
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    for paragraph in cell.paragraphs:
                        text += paragraph.text + "\n"
        return text
    except Exception as e:
        print(f"Error extracting DOCX: {e}")
        return ""

def extract_text_from_url(url):
    try:
        response = requests.get(url, timeout=30)
        if response.status_code == 200:
            content_type = response.headers.get('content-type', '').lower()
            if url.lower().endswith('.pdf') or 'pdf' in content_type:
                return extract_text_from_pdf(response.content)
            elif url.lower().endswith('.docx') or 'wordprocessingml' in content_type or url.lower().endswith('.doc') or 'msword' in content_type:
                return extract_text_from_docx(response.content)
            else:
                return response.text
    except Exception as e:
        print(f"Error extracting from URL: {e}")
    return ""

def extract_skills_with_gemini(text):
    """Dynamically extracts all skills using Gemini AI instead of hardcoded lists."""
    if not model or not text:
        return []
        
    prompt = f"""
You are an expert technical recruiter AI. Extract all the technical skills, programming languages, tools, frameworks, and significant soft skills from the following resume text.
Normalize the skills (e.g., "React.js" and "React" become "React", "ML" becomes "Machine Learning").
Return ONLY a comma-separated list of skills, nothing else. No markdown, no explanations.

Resume text:
{text}
"""
    try:
        response = model.generate_content(prompt)
        # Parse the comma separated string
        skills = [s.strip() for s in response.text.split(',') if s.strip()]
        # Remove duplicates while maintaining order
        return list(dict.fromkeys(skills))
    except Exception as e:
        print(f"Error extracting skills with Gemini: {e}")
        return []

@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'healthy',
        'service': 'Gemini AI Integration',
        'gemini_configured': bool(model)
    })

@app.route('/extract-skills', methods=['POST'])
def extract_skills():
    try:
        data = request.get_json()
        if not data: return jsonify({'error': 'No data provided'}), 400
        
        text = data.get('text', '')
        resume_url = data.get('resume_url', '')
        
        if resume_url and not text:
            text = extract_text_from_url(resume_url)
            
        if not text: 
            return jsonify({'error': 'No text or resume URL provided'}), 400
            
        if not model:
            return jsonify({'error': 'Gemini API not configured'}), 500

        skills = extract_skills_with_gemini(text)
        
        return jsonify({
            'success': True,
            'skills': skills,
            'skill_count': len(skills),
            'text_length': len(text),
            'resume_text': text,
            'method': 'gemini-1.5-flash'
        })
    except Exception as e:
        return jsonify({'error': f'Error extracting skills: {str(e)}'}), 500

@app.route('/extract-skills-file', methods=['POST'])
def extract_skills_file():
    try:
        data = request.get_json()
        if not data: return jsonify({'error': 'No data provided'}), 400
        
        file_b64 = data.get('file_b64')
        filename = (data.get('filename') or '').lower()
        content_type = (data.get('content_type') or '').lower()
        
        if not file_b64: return jsonify({'error': 'file_b64 is required'}), 400
        
        try:
            file_bytes = base64.b64decode(file_b64)
        except Exception:
            return jsonify({'error': 'Invalid base64 in file_b64'}), 400

        text = ""
        if filename.endswith('.pdf') or 'pdf' in content_type:
            text = extract_text_from_pdf(file_bytes)
        elif filename.endswith('.docx') or 'wordprocessingml' in content_type or filename.endswith('.doc') or 'msword' in content_type:
            text = extract_text_from_docx(file_bytes)
        else:
            text = extract_text_from_pdf(file_bytes)
            if not text: text = extract_text_from_docx(file_bytes)
            if not text:
                try: text = file_bytes.decode('utf-8', errors='ignore')
                except Exception: text = ""

        if not text: 
            return jsonify({'error': 'Could not extract text from file'}), 400
            
        if not model:
            return jsonify({'error': 'Gemini API not configured'}), 500

        skills = extract_skills_with_gemini(text)

        return jsonify({
            'success': True,
            'skills': skills,
            'skill_count': len(skills),
            'text_length': len(text),
            'resume_text': text,
            'method': 'gemini-1.5-flash',
            'source': 'file'
        })
    except Exception as e:
        return jsonify({'error': f'Error extracting skills from file: {str(e)}'}), 500

@app.route('/evaluate-resume', methods=['POST'])
def evaluate_resume():
    """Evaluate resume against job requirements using the detailed prompt specification"""
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'No data provided'}), 400
            
        resume_text = data.get('resume_text', '')
        job_requirements = data.get('job_requirements', '')
        
        if not resume_text or not job_requirements:
            return jsonify({'error': 'Both resume_text and job_requirements are required'}), 400
            
        if not model:
            return jsonify({'error': 'Gemini API key is not configured'}), 500
            
        prompt = f"""You are an AI-powered resume screening assistant.

Your task is to evaluate a candidate's resume against the given target skills (job requirements) and provide a detailed analysis of their skill proficiency. 

### Input:

1. Target Skills / Job Requirements:
{job_requirements}

2. Candidate Resume Text:
{resume_text}

---

### Instructions:

1. Analyze the full resume (including projects, certificates, achievements, and experiences).
2. Calculate a Match Accuracy Percentage (0–100%) representing how many of the target skills are meaningfully present in the resume. This is the overall score.
3. For EVERY target skill, determine the candidate's Proficiency Percentage (0-100%) and Proficiency Level (e.g., Basic, Intermediate, Advanced, Expert) by scrutinizing the entire resume context. Ensure you consider:
   * Projects where the skill was used.
   * Achievements, awards, or certificates related to the skill.
   * Professional experience or coursework.
   If a skill is fully absent, its proficiency is 0% (None). If it's a basic mention, it's a low percentage (e.g. 20-30%). If backed with strong projects/certificates, it's higher.
4. Provide constructive suggestions to improve the resume for any missing or weakly demonstrated skills.

---

### Output Format:

**Match Accuracy:** XX%

**Skill Proficiency Breakdown:**

* **[Skill 1]** - XX% Proficiency (Level: [Basic/Intermediate/Advanced/Expert])
  - *Context/Evidence*: [Explain how strongly this skill is demonstrated based on projects, certificates, etc.]
  
* **[Skill 2]** - XX% Proficiency (Level: [Basic/Intermediate/Advanced/Expert])
  - *Context/Evidence*: [Explain how strongly this skill is demonstrated based on projects, certificates, etc.]

**Missing Skills:**
* List any target skills completely missing from the resume.

**Suggestions for Improvement:**
* Suggest how to boost proficiency (e.g., add certifications, projects) for weak or missing skills.

---

### Rules:
* Strictly base evaluations on the provided resume text. Do NOT hallucinate.
* Keep the analysis detailed but easy to read.
"""
        
        response = model.generate_content(prompt)
        
        return jsonify({
            'success': True,
            'evaluation': response.text
        })
        
    except Exception as e:
        print(f"Error evaluating resume: {e}")
        return jsonify({
            'error': f'Error evaluating resume: {str(e)}'
        }), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5002))
    debug = os.environ.get('FLASK_ENV') == 'development'
    
    print(f"Starting Gemini AI Skill Extraction Service on port {port}")
    print(f"Available endpoints:")
    print(f"   - GET  /health")
    print(f"   - POST /extract-skills")
    print(f"   - POST /extract-skills-file")
    print(f"   - POST /evaluate-resume")
    
    app.run(host='0.0.0.0', port=port, debug=debug)
