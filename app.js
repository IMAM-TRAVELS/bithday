import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, addDoc, doc, getDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD6O5FJEiM8Ni0VYc87GbizxE5Tp7OYUqo",
  authDomain: "birthday-330f7.firebaseapp.com",
  projectId: "birthday-330f7",
  storageBucket: "birthday-330f7.firebasestorage.app",
  messagingSenderId: "992030178442",
  appId: "1:992030178442:web:40070f463416650298c173",
  measurementId: "G-F3XQF0JYZV"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let base64ImageStr = '';
let globalPayloadCached = null;
let currentActiveDocId = '';

// Automatically detect current page type
const currentFilename = window.location.pathname.split('/').pop() || 'index.html';
let pageModuleType = '';
if (currentFilename === 'birthday.html') pageModuleType = 'birthday';
else if (currentFilename === 'soory.html') pageModuleType = 'sorry';
else if (currentFilename === 'achievement.html') pageModuleType = 'congrats';

const urlParams = new URLSearchParams(window.location.search);

// INITIAL LOAD RUNTIME VALIDATOR
window.addEventListener('DOMContentLoaded', async () => {
    // 1. Setup Form Input Event listeners safely if fields exist
    const submitBtn = document.getElementById('submit-btn');
    if (submitBtn) submitBtn.addEventListener('click', generateShareableLink);

    const imgInput = document.getElementById('input-photo');
    if (imgInput) imgInput.addEventListener('change', (e) => handleImageUpload(e.target));

    const copyBtn = document.getElementById('copy-btn');
    if (copyBtn) copyBtn.addEventListener('click', copyToClipboard);

    const authVerifyBtn = document.getElementById('auth-verify-btn');
    if (authVerifyBtn) authVerifyBtn.addEventListener('click', verifyVaultAccess);

    // 2. If Dynamic link has 'id', execute Presentation Sequence
    if (urlParams.has('id')) {
        currentActiveDocId = urlParams.get('id');
        
        // Hide Form, show Global Loader instantly
        toggleElementVisibility('form-screen', false);
        toggleElementVisibility('global-loader', true);

        try {
            const docRef = doc(db, "greetings", currentActiveDocId);
            const docSnap = await getDoc(docRef);
            
            if (docSnap.exists()) {
                const data = docSnap.data();
                
                // Expiry Check Logic
                const now = Date.now();
                const recordCreated = data.createdAt ? data.createdAt.toMillis() : now;
                const validityPeriod = data.expiresIn || 86400000;

                if (now - recordCreated > validityPeriod) {
                    await deleteDoc(docRef);
                    alert("🔒 This dynamic link data partition has expired.");
                    window.location.href = currentFilename;
                    return;
                }

                globalPayloadCached = data;
                toggleElementVisibility('global-loader', false);

                // Password Verification route check
                if (data.pass) {
                    toggleElementVisibility('auth-screen', true);
                } else {
                    renderPresentationCard(data);
                }
            } else {
                fallbackToFormWorkspace();
            }
        } catch (e) {
            console.error(e);
            fallbackToFormWorkspace();
        }
    }
});

// INTERFACE DATA POPULATION RENDERER
function renderPresentationCard(data) {
    toggleElementVisibility('auth-screen', false);
    toggleElementVisibility('form-screen', false);
    toggleElementVisibility('display-screen', true);

    if (pageModuleType === 'birthday') {
        document.getElementById('bday-title').innerText = `Happy Birthday, ${data.n || 'Dear'}! 🎉`;
        document.getElementById('bday-message').innerText = `"${data.txt || ''}"`;
        if (data.img) {
            document.getElementById('user-avatar').src = data.img;
            toggleElementVisibility('avatar-container', true);
        }
        window.triggerConfettiRain = function() {
            confetti({ particleCount: 150, spread: 80, origin: { y: 0.65 }, colors: ['#6366f1', '#a855f7', '#ffffff'] });
        };
        setTimeout(window.triggerConfettiRain, 500);

    } else if (pageModuleType === 'sorry') {
        document.getElementById('sorry-message').innerText = `"${data.txt || ''}"`;
        setupSorryInteractiveElements(data.n);

    } else if (pageModuleType === 'congrats') {
        document.getElementById('achieve-title').innerText = `Congratulations, ${data.n || 'Champion'}!`;
        document.getElementById('achieve-message').innerText = `"${data.txt || ''}"`;
        if (data.img) {
            document.getElementById('achievement-img').src = data.img;
            toggleElementVisibility('photo-frame', true);
        }
        window.fireVictoryConfetti = function() {
            confetti({ particleCount: 140, spread: 70, origin: { y: 0.65 }, colors: ['#10b981', '#34d399', '#ffffff'] });
        };
        setTimeout(window.fireVictoryConfetti, 500);
    }
}

// LINK GENERATION ENGINE
async function generateShareableLink() {
    const nameValue = document.getElementById('input-name').value.trim();
    const msgValue = document.getElementById('input-message').value.trim();
    const passValue = document.getElementById('input-password').value.trim();
    const expiryValue = parseInt(document.getElementById('input-expiry').value);
    const submitBtn = document.getElementById('submit-btn');

    if (!nameValue || !msgValue) {
        alert("Please provide Recipient Name and Presentation Message.");
        return;
    }

    try {
        submitBtn.innerText = "Syncing with Cloud Partition...";
        submitBtn.disabled = true;

        const dataObject = {
            m: pageModuleType, // e.g., birthday, sorry, congrats
            n: nameValue,
            txt: msgValue,
            img: base64ImageStr,
            pass: passValue || null,
            expiresIn: expiryValue,
            createdAt: serverTimestamp()
        };

        const docRef = await addDoc(collection(db, "greetings"), dataObject);
        const currentHref = window.location.href.split('?')[0];
        
        // Output production direct url -> birthday.html?id=XYZ
        document.getElementById('output-url').value = `${currentHref}?id=${docRef.id}`;
        toggleElementVisibility('link-output-box', true);
    } catch (error) {
        console.error(error);
        alert("Database transaction mapping failed.");
    } finally {
        submitBtn.innerText = "Compile Link Partition";
        submitBtn.disabled = false;
    }
}

// INTERACTIVE SORRY PANEL TIMELINE 
function setupSorryInteractiveElements(recipientName) {
    const yesBtn = document.getElementById('yes-btn');
    const noBtn = document.getElementById('no-btn');
    let currentStage = 0;

    const targetStages = [
        { title: `Please click Yes, ${recipientName} 🥺`, gif: "https://media.tenor.com/71nSgYAAAAi/mochi-peach.gif" },
        { title: "Think about it again carefully! 💔", gif: "https://media.tenor.com/8b7-6h0AAAAi/peach-goma.gif" },
        { title: "No is missing from system grid! 😡", gif: "https://media.tenor.com/Z7_D9hR_M90AAAAi/peach-goma-love.gif" }
    ];

    const escapeLogic = () => {
        if (currentStage < targetStages.length) {
            document.getElementById('sorry-heading').innerText = targetStages[currentStage].title;
            document.getElementById('sorry-gif').src = targetStages[currentStage].gif;
            currentStage++;
        }
        const padding = 60;
        const maxX = window.innerWidth - noBtn.offsetWidth - padding;
        const maxY = window.innerHeight - noBtn.offsetHeight - padding;
        noBtn.style.position = 'fixed';
        noBtn.style.left = Math.max(padding, Math.floor(Math.random() * maxX)) + 'px';
        noBtn.style.top = Math.max(padding, Math.floor(Math.random() * maxY)) + 'px';
        noBtn.style.zIndex = "9999";
    };

    noBtn.addEventListener('mouseover', escapeLogic);
    noBtn.addEventListener('click', escapeLogic);

    yesBtn.addEventListener('click', () => {
        document.getElementById('sorry-heading').innerText = "Hehehehe, I knew it! Love you too ❤️";
        document.getElementById('sorry-gif').src = "https://media.tenor.com/Z7_D9hR_M90AAAAi/peach-goma-love.gif";
        noBtn.style.display = 'none';
        yesBtn.disabled = true;
        yesBtn.innerText = "Forgiven Forever 🎉";
        confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
    });
}

// HELPERS UTILITIES 
function verifyVaultAccess() {
    const enteredPass = document.getElementById('vault-password').value.trim();
    if (globalPayloadCached && enteredPass === globalPayloadCached.pass) {
        renderPresentationCard(globalPayloadCached);
    } else {
        alert("Incorrect decryption key!");
    }
}

function handleImageUpload(input) {
    const file = input.files[0];
    if (file) {
        if (file.size > 800000) {
            alert("Image size must be less than 800KB.");
            input.value = '';
            return;
        }
        document.getElementById('file-status').innerText = file.name;
        const reader = new FileReader();
        reader.onload = function(e) { base64ImageStr = e.target.result; };
        reader.readAsDataURL(file);
    }
}

function copyToClipboard() {
    const copyText = document.getElementById('output-url');
    copyText.select();
    navigator.clipboard.writeText(copyText.value);
    const copyBtn = document.getElementById('copy-btn');
    copyBtn.innerText = "Copied! ✔";
    setTimeout(() => { copyBtn.innerText = "Copy"; }, 2000);
}

function fallbackToFormWorkspace() {
    toggleElementVisibility('global-loader', false);
    toggleElementVisibility('form-screen', true);
}

function toggleElementVisibility(id, show) {
    const el = document.getElementById(id);
    if (!el) return;
    if (show) {
        el.classList.remove('hidden-view', 'hidden-element', 'logic-hidden');
    } else {
        el.classList.add('hidden-view');
    }
}

// Function to handle AI enhancement
function setupAIEnhancement() {
    const aiBtn = document.getElementById('ai-enhance-btn');
    const msgInput = document.getElementById('input-msg'); // Sabhi pages par textarea ki ID 'input-msg' rakhein

    if (aiBtn && msgInput) {
        aiBtn.addEventListener('click', async () => {
            const originalText = msgInput.value;
            aiBtn.innerText = "Generating Professional Draft...";
            
            // Simulation of AI processing
            const refinedText = await getProfessionalCopy(originalText, pageModuleType);
            msgInput.value = refinedText;
            
            aiBtn.innerText = "✨ Refined!";
            setTimeout(() => aiBtn.innerText = "Refine with AI", 3000);
        });
    }
}

// Logic based on Module Type (Birthday/Sorry/Achievement)
function getProfessionalCopy(text, type) {
    const tones = {
        birthday: "Celebrate this special milestone with elegance. Your presence is a gift, and we honor your journey today.",
        soory: "I sincerely apologize for the oversight. I value our relationship deeply and hope we can move forward with understanding.",
        achievement: "This accomplishment stands as a testament to your exceptional dedication and strategic excellence."
    };
    return new Promise(resolve => setTimeout(() => resolve(tones[type] || text), 1000));
}