import "./style.css";
import { auth, db, storage } from "./firebase.js";
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  onAuthStateChanged, sendEmailVerification, updateProfile
} from "firebase/auth";
import {
  collection, doc, setDoc, addDoc, getDoc, getDocs, query, where,
  orderBy, limit, onSnapshot, serverTimestamp, deleteDoc
} from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";

const $ = (s) => document.querySelector(s);
const app = $("#app");
let currentUser = null, stopFeed = null, stopChats = null, stopMessages = null;
let activeChat = null, selectedFile = null;

app.innerHTML = `
<header class="top"><a class="brand" href="#"><span class="mark">o</span> orbit</a>
 <div class="topright"><button id="theme" class="icon">☾</button><span id="who" class="muted small"></span><button id="authBtn" class="primary">Log in / Sign up</button></div></header>
<main class="layout">
 <aside class="sidebar"><div class="profile-mini"><div class="avatar" id="avatar">G</div><div><b id="displayName">Guest</b><div class="muted small">Your Orbit profile</div></div></div>
 <nav><button class="active" data-tab="feed">⌂ <span>Feed</span></button><button data-tab="chats">✉ <span>Messages</span></button><button data-tab="profile">◉ <span>Profile</span></button></nav>
 <p class="muted tiny">A kinder corner of the internet.</p></aside>
 <section class="content">
  <section id="feedTab" class="tab active"><div class="heading"><div><p class="eyebrow">YOUR COMMUNITY</p><h1>Your feed</h1></div><button class="outline" id="refresh">Refresh</button></div>
   <form id="postForm" class="composer"><textarea id="postText" maxlength="1000" placeholder="What's happening in your orbit?" required></textarea><div class="compose-bottom"><label class="file-label">＋ Add image <input id="postImage" type="file" accept="image/jpeg,image/png,image/webp" hidden></label><span id="fileName" class="muted tiny"></span><button class="primary">Publish</button></div></form>
   <div id="feed"><div class="empty">Sign in to load your community feed.</div></div>
  </section>
  <section id="chatsTab" class="tab"><div class="heading"><div><p class="eyebrow">STAY CONNECTED</p><h1>Messages</h1></div></div>
   <div class="chat-layout"><div class="chat-list card"><form id="newChatForm"><input id="chatUsername" placeholder="Start chat: exact username" required><button class="primary">＋</button></form><div id="chatList" class="muted small">Sign in to see conversations.</div></div>
   <div class="chat-window card"><div id="chatTitle" class="chat-title">Choose a conversation</div><div id="messages" class="messages"><div class="empty">Your private conversations appear here.</div></div><form id="messageForm" class="send-row"><input id="messageText" maxlength="2000" placeholder="Write a message…" disabled required><button class="primary" disabled id="sendBtn">Send</button></form></div></div>
  </section>
  <section id="profileTab" class="tab"><div class="heading"><div><p class="eyebrow">YOUR SPACE</p><h1>Profile</h1></div></div><div class="card profile-card"><div class="avatar big" id="profileAvatar">G</div><h2 id="profileTitle">Guest</h2><p id="profileBio" class="muted">Sign in to create your profile.</p><form id="profileForm"><input id="username" placeholder="Unique username (e.g. alex_07)" pattern="[a-zA-Z0-9_]{3,20}" required><input id="bio" maxlength="160" placeholder="A short bio"><button class="primary">Save profile</button></form><div class="muted tiny">Usernames are public. Do not include phone numbers, addresses, school names, or other private details.</div></div></section>
 </section>
</main>
<div id="modal" class="modal-bg"><section class="modal card"><button id="closeModal" class="close">×</button><h2>Welcome to Orbit</h2><p class="muted small">Create an account or sign in to continue.</p><div class="auth-tabs"><button id="signupMode" class="active">Sign up</button><button id="loginMode">Log in</button></div>
 <form id="authForm"><input id="authName" placeholder="Display name" maxlength="35"><input id="authEmail" type="email" placeholder="Email address" required autocomplete="email"><input id="authPassword" type="password" placeholder="Password (at least 8 characters)" minlength="8" required autocomplete="current-password"><button class="primary full" id="authSubmit">Create account</button></form><p id="authError" class="error"></p><p class="tiny muted">Use a password you do not use anywhere else. Never share your password.</p></section></div>
<div id="toast" class="toast"></div>`;

const styles = document.createElement("style");
styles.textContent = "";
document.head.append(styles);

function toast(message) {
  const node = $("#toast"); node.textContent = message; node.classList.add("show");
  setTimeout(() => node.classList.remove("show"), 2800);
}
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}
function setTab(tab) {
  document.querySelectorAll(".tab").forEach(x => x.classList.remove("active"));
  $(`#${tab}Tab`).classList.add("active");
  document.querySelectorAll("[data-tab]").forEach(x => x.classList.toggle("active", x.dataset.tab === tab));
}
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => setTab(b.dataset.tab));

let signupMode = true;
function openAuth() { $("#modal").classList.add("show"); $("#authError").textContent = ""; }
function mode(signup) {
  signupMode = signup;
  $("#signupMode").classList.toggle("active", signup);
  $("#loginMode").classList.toggle("active", !signup);
  $("#authName").hidden = !signup;
  $("#authName").required = signup;
  $("#authSubmit").textContent = signup ? "Create account" : "Log in";
  $("#authPassword").autocomplete = signup ? "new-password" : "current-password";
}
$("#authBtn").onclick = () => currentUser ? signOut(auth) : openAuth();
$("#closeModal").onclick = () => $("#modal").classList.remove("show");
$("#modal").onclick = e => { if (e.target === $("#modal")) $("#modal").classList.remove("show"); };
$("#signupMode").onclick = () => mode(true);
$("#loginMode").onclick = () => mode(false);
mode(true);

$("#authForm").onsubmit = async e => {
  e.preventDefault(); $("#authError").textContent = "";
  const email = $("#authEmail").value.trim(), password = $("#authPassword").value;
  try {
    if (signupMode) {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      const displayName = $("#authName").value.trim();
      await updateProfile(credential.user, { displayName });
      await setDoc(doc(db, "users", credential.user.uid), {
        uid: credential.user.uid, displayName, username: `user_${credential.user.uid.slice(0,8)}`,
        bio: "", photoURL: "", createdAt: serverTimestamp()
      });
      await sendEmailVerification(credential.user);
      toast("Account created. Please check your email to verify it.");
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      toast("Welcome back!");
    }
    $("#modal").classList.remove("show");
  } catch (err) { $("#authError").textContent = friendlyError(err.code); }
};
function friendlyError(code) {
  const errors = {
    "auth/email-already-in-use":"That email already has an account.",
    "auth/invalid-email":"Enter a valid email address.",
    "auth/weak-password":"Choose a stronger password.",
    "auth/invalid-credential":"Email or password was not recognized.",
    "auth/too-many-requests":"Too many attempts. Please try again later.",
    "auth/network-request-failed":"Network problem. Check your connection."
  };
  return errors[code] || "Something went wrong. Please try again.";
}

onAuthStateChanged(auth, async user => {
  currentUser = user;
  if (stopFeed) stopFeed(); if (stopChats) stopChats(); if (stopMessages) stopMessages();
  activeChat = null;
  $("#authBtn").textContent = user ? "Log out" : "Log in / Sign up";
  $("#who").textContent = user ? user.email : "Guest mode";
  $("#displayName").textContent = user?.displayName || "Guest";
  $("#avatar").textContent = (user?.displayName || "G")[0].toUpperCase();
  $("#profileAvatar").textContent = (user?.displayName || "G")[0].toUpperCase();
  $("#profileTitle").textContent = user?.displayName || "Guest";
  if (user) {
    const profile = await getDoc(doc(db, "users", user.uid));
    if (profile.exists()) {
      const p = profile.data();
      $("#username").value = p.username || "";
      $("#bio").value = p.bio || "";
      $("#profileBio").textContent = p.bio || "Add a short bio.";
    }
    subscribeFeed(); subscribeChats();
    $("#postText").disabled = false;
    $("#messageText").disabled = true;
  } else {
    $("#feed").innerHTML = '<div class="empty">Sign in to load your community feed.</div>';
    $("#chatList").textContent = "Sign in to see conversations.";
    $("#postText").disabled = true;
  }
});

let selectedFile = null;
$("#postImage").onchange = e => {
  selectedFile = e.target.files[0] || null;
  if (selectedFile && selectedFile.size > 5 * 1024 * 1024) {
    selectedFile = null; e.target.value = ""; $("#fileName").textContent = "";
    toast("Image must be smaller than 5 MB."); return;
  }
  $("#fileName").textContent = selectedFile ? selectedFile.name : "";
};

$("#postForm").onsubmit = async e => {
  e.preventDefault();
  if (!currentUser) return openAuth();
  const text = $("#postText").value.trim();
  if (!text && !selectedFile) return;
  try {
    let imageURL = "";
    if (selectedFile) {
      const imageRef = ref(storage, `post-images/${currentUser.uid}/${crypto.randomUUID()}-${selectedFile.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`);
      const uploaded = await uploadBytes(imageRef, selectedFile, { contentType: selectedFile.type });
      imageURL = await getDownloadURL(uploaded.ref);
    }
    await addDoc(collection(db, "posts"), {
      authorId: currentUser.uid, authorName: currentUser.displayName || "Orbit member",
      text, imageURL, createdAt: serverTimestamp()
    });
    $("#postText").value = ""; $("#postImage").value = ""; $("#fileName").textContent = ""; selectedFile = null;
    toast("Post published!");
  } catch (err) { toast("Could not publish. Check Firebase setup and rules."); console.error(err); }
};

function subscribeFeed() {
  const q = query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(50));
  stopFeed = onSnapshot(q, async snapshot => {
    $("#feed").innerHTML = "";
    if (snapshot.empty) { $("#feed").innerHTML = '<div class="empty">No posts yet. Start the conversation!</div>'; return; }
    for (const postDoc of snapshot.docs) {
      const p = postDoc.data(), id = postDoc.id;
      const article = document.createElement("article"); article.className = "post card";
      article.innerHTML = `<div class="post-author"><div class="avatar">${escapeHtml((p.authorName||"O")[0].toUpperCase())}</div><div><b>${escapeHtml(p.authorName||"Orbit member")}</b><div class="muted tiny">Orbit community</div></div></div><p>${escapeHtml(p.text||"")}</p>${p.imageURL?`<img class="post-image" src="${escapeHtml(p.imageURL)}" alt="Post image" loading="lazy">`:""}<div class="post-footer"><button class="outline like">♡ Like</button><button class="outline comment-toggle">Comment</button>${p.authorId===currentUser.uid?'<button class="outline delete">Delete</button>':""}</div><div class="comments"></div>`;
      article.querySelector(".like").onclick = () => toast("Like interaction can be added with a dedicated likes subcollection in the next iteration.");
      article.querySelector(".comment-toggle").onclick = () => addCommentUI(article, id);
      if (p.authorId === currentUser.uid) article.querySelector(".delete").onclick = async () => {
        if (confirm("Delete this post?")) try { await deleteDoc(doc(db,"posts",id)); toast("Post deleted."); } catch { toast("Delete failed."); }
      };
      $("#feed").append(article);
    }
  }, err => { console.error(err); toast("Feed unavailable. Check Firestore rules."); });
}
function addCommentUI(article, postId) {
  if (article.querySelector(".comment-form")) return;
  const form = document.createElement("form"); form.className = "comment-form";
  form.innerHTML = '<input maxlength="500" placeholder="Write a comment…" required><button class="primary">Send</button>';
  form.onsubmit = async e => {
    e.preventDefault();
    try {
      await addDoc(collection(db,"posts",postId,"comments"), {
        authorId: currentUser.uid, authorName: currentUser.displayName || "Orbit member",
        text: form.querySelector("input").value.trim(), createdAt: serverTimestamp()
      });
      form.remove(); toast("Comment added.");
    } catch (err) { console.error(err); toast("Comment could not be sent."); }
  };
  article.querySelector(".comments").append(form);
}

$("#profileForm").onsubmit = async e => {
  e.preventDefault(); if (!currentUser) return openAuth();
  const username = $("#username").value.trim().toLowerCase();
  try {
    const profileRef = doc(db,"users",currentUser.uid);
    await setDoc(profileRef,{username,bio:$("#bio").value.trim(),displayName:currentUser.displayName||"Orbit member"},{merge:true});
    toast("Profile saved.");
  } catch (err) { console.error(err); toast("Profile save failed. Username may already be taken."); }
};

function subscribeChats() {
  const q = query(collection(db,"conversations"),where("members","array-contains",currentUser.uid),orderBy("updatedAt","desc"),limit(30));
  stopChats = onSnapshot(q, snap => {
    $("#chatList").innerHTML = "";
    if (snap.empty) $("#chatList").innerHTML = '<p class="muted tiny">No chats yet. Start one with a username.</p>';
    snap.forEach(d => {
      const c = d.data(), other = (c.members||[]).find(uid => uid !== currentUser.uid) || currentUser.uid;
      const name = c.memberNames?.[other] || "Orbit member";
      const b = document.createElement("button"); b.className = "chat-item"; b.textContent = name;
      b.onclick = () => openChat(d.id,c,name); $("#chatList").append(b);
    });
  }, err => { console.error(err); toast("Could not load chats. Check Firestore indexes and rules."); });
}
$("#newChatForm").onsubmit = async e => {
  e.preventDefault(); if (!currentUser) return openAuth();
  const username = $("#chatUsername").value.trim().toLowerCase();
  try {
    const users = await getDocs(query(collection(db,"users"),where("username","==",username),limit(1)));
    if (users.empty) return toast("No user found with that username.");
    const otherDoc = users.docs[0], other = otherDoc.data();
    if (other.uid === currentUser.uid) return toast("You cannot start a chat with yourself.");
    const existing = await getDocs(query(collection(db,"conversations"),where("members","array-contains",currentUser.uid)));
    const found = existing.docs.find(d => d.data().members.includes(other.uid));
    let chatId = found?.id;
    if (!chatId) {
      const chat = await addDoc(collection(db,"conversations"),{
        members:[currentUser.uid,other.uid],
        memberNames:{[currentUser.uid]:currentUser.displayName||"Orbit member",[other.uid]:other.displayName||"Orbit member"},
        createdAt:serverTimestamp(),updatedAt:serverTimestamp(),lastMessage:""
      });
      chatId=chat.id;
    }
    $("#chatUsername").value="";
    const chatDoc = await getDoc(doc(db,"conversations",chatId));
    openChat(chatId,chatDoc.data(),other.displayName||"Orbit member");
  } catch(err) { console.error(err); toast("Could not start chat. Check Firestore rules."); }
};
function openChat(id,data,name) {
  activeChat=id; $("#chatTitle").textContent=name;
  $("#messageText").disabled=false; $("#sendBtn").disabled=false;
  if(stopMessages) stopMessages();
  const q=query(collection(db,"conversations",id,"messages"),orderBy("createdAt","asc"),limit(100));
  stopMessages=onSnapshot(q,snap=>{
    $("#messages").innerHTML="";
    snap.forEach(d=>{
      const m=d.data(), div=document.createElement("div");
      div.className="message "+(m.senderId===currentUser.uid?"mine":"");
      div.textContent=(m.senderId===currentUser.uid?"You: ":`${m.senderName||"Member"}: `)+m.text;
      $("#messages").append(div);
    });
    $("#messages").scrollTop=$("#messages").scrollHeight;
  },err=>{console.error(err);toast("Could not load messages.")});
}
$("#messageForm").onsubmit=async e=>{
  e.preventDefault(); const text=$("#messageText").value.trim();
  if(!currentUser||!activeChat||!text)return;
  try {
    await addDoc(collection(db,"conversations",activeChat,"messages"),{
      senderId:currentUser.uid,senderName:currentUser.displayName||"Orbit member",text,createdAt:serverTimestamp()
    });
    await setDoc(doc(db,"conversations",activeChat),{lastMessage:text.slice(0,120),updatedAt:serverTimestamp()},{merge:true});
    $("#messageText").value="";
  } catch(err){console.error(err);toast("Message could not be sent.")}
};

$("#theme").onclick=()=>{
  const dark=document.documentElement.dataset.theme!=="dark";
  document.documentElement.dataset.theme=dark?"dark":"light";
  $("#theme").textContent=dark?"☀":"☾";localStorage.setItem("orbit-theme",dark?"dark":"light");
};
if(localStorage.getItem("orbit-theme")==="dark"){document.documentElement.dataset.theme="dark";$("#theme").textContent="☀"}
$("#refresh").onclick=()=>toast("The live feed updates automatically.");
