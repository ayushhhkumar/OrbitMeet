import React, { useState, useRef, useEffect } from "react";
import { Button, TextField } from "../utils/mui";
import { io } from "socket.io-client";
import styles from "../styles/videocomponent.module.css";

import IconButton from "@mui/material/IconButton";
import VideocamIcon from "@mui/icons-material/Videocam";
import VideocamOffIcon from "@mui/icons-material/VideocamOff";
import CallEndIcon from "@mui/icons-material/CallEnd";
import MicIcon from "@mui/icons-material/Mic";
import MicOffIcon from "@mui/icons-material/MicOff";
import ScreenShareIcon from "@mui/icons-material/ScreenShare";
import ScreenShareStopIcon from "@mui/icons-material/StopScreenShare";
import Badge from "@mui/material/Badge";
import ChatIcon from "@mui/icons-material/Chat";

import { useNavigate } from "react-router-dom"; // ✅ FIX

const server_url = "http://localhost:8000";

var connections = {};

const peerConfigConnections = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

export default function VideoMeetComponent() {
  const socketRef = useRef();
  const socketIdRef = useRef();
  const localVideoRef = useRef();
  const videoRef = useRef([]);

  const [videoAvailable, setVideoAvailable] = useState(true);
  const [audioAvailable, setAudioAvailable] = useState(true);
  const [video, setVideo] = useState(true);
  const [audio, setAudio] = useState(true);
  const [videos, setVideos] = useState([]);

  const [showModal, setModal] = useState(true);

  const [screen, setScreen] = useState(false);
  const [screenAvailable, setScreenAvailable] = useState(false);

  const [messages, setMessages] = useState([]); // ✅ correct state
  const [message, setMessage] = useState("");

  const [newMessages, setNewMessages] = useState(3);
  const [askForUsername, setAskForUsername] = useState(true);
  const [username, setUsername] = useState("");

  const routerTo = useNavigate(); // ✅ FIX

  useEffect(() => {
    getPermissions();
  }, []);

  const getPermissions = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      setVideoAvailable(true);
      setAudioAvailable(true);
      setScreenAvailable(!!navigator.mediaDevices.getDisplayMedia);

      window.localStream = stream;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.log(err);
    }
  };

  const gotMessageFromServer = (fromId, message) => {
    const signal = JSON.parse(message);

    if (fromId !== socketIdRef.current) {
      if (signal.sdp) {
        connections[fromId]
          .setRemoteDescription(new RTCSessionDescription(signal.sdp))
          .then(() => {
            if (signal.sdp.type === "offer") {
              connections[fromId].createAnswer().then((description) => {
                connections[fromId]
                  .setLocalDescription(description)
                  .then(() => {
                    socketRef.current.emit(
                      "signal",
                      fromId,
                      JSON.stringify({
                        sdp: connections[fromId].localDescription,
                      })
                    );
                  });
              });
            }
          });
      }

      if (signal.ice) {
        connections[fromId].addIceCandidate(
          new RTCIceCandidate(signal.ice)
        );
      }
    }
  };

  // ✅ FIXED chat handler
  const addMessage = (data, sender, socketIdSender) => {
    setMessages((prev) => [...prev, { sender, data }]);

    if (socketIdSender !== socketIdRef.current) {
      setNewMessages((prev) => prev + 1);
    }
  };

  const connectToSocketServer = () => {
    socketRef.current = io(server_url);

    socketRef.current.on("signal", gotMessageFromServer);

    socketRef.current.on("connect", () => {
      socketIdRef.current = socketRef.current.id;
      socketRef.current.emit("join-call", window.location.href);

      // ✅ FIX: listen chat
      socketRef.current.on("chat-message", addMessage);

      socketRef.current.on("user-joined", (id, clients) => {
        clients.forEach((socketListId) => {
          connections[socketListId] = new RTCPeerConnection(
            peerConfigConnections
          );

          connections[socketListId].onicecandidate = (event) => {
            if (event.candidate) {
              socketRef.current.emit(
                "signal",
                socketListId,
                JSON.stringify({ ice: event.candidate })
              );
            }
          };

          connections[socketListId].ontrack = (event) => {
            const stream = event.streams[0];

            let videoExists = videoRef.current.find(
              (v) => v.socketId === socketListId
            );

            if (videoExists) {
              const updated = videoRef.current.map((v) =>
                v.socketId === socketListId ? { ...v, stream } : v
              );
              videoRef.current = updated;
              setVideos(updated);
            } else {
              const updated = [
                ...videoRef.current,
                { socketId: socketListId, stream },
              ];
              videoRef.current = updated;
              setVideos(updated);
            }
          };

          if (window.localStream) {
            window.localStream.getTracks().forEach((track) => {
              connections[socketListId].addTrack(
                track,
                window.localStream
              );
            });
          }
        });

        if (id === socketIdRef.current) {
          for (let id2 in connections) {
            if (id2 === socketIdRef.current) continue;

            connections[id2].createOffer().then((description) => {
              connections[id2].setLocalDescription(description).then(() => {
                socketRef.current.emit(
                  "signal",
                  id2,
                  JSON.stringify({
                    sdp: connections[id2].localDescription,
                  })
                );
              });
            });
          }
        }
      });
    });
  };

  const connect = () => {
    setAskForUsername(false);
    connectToSocketServer();
  };

  const handleVideo = () => setVideo(!video);
  const handleAudio = () => setAudio(!audio);
  const handleScreen = () => setScreen(!screen);

  // ✅ FIXED sendMessage
  const sendMessage = () => {
    socketRef.current.emit("chat-message", message, username);
    setMessage(""); // only clear input
  };

  const handleEndCall = () => {
    try {
      let tracks = localVideoRef.current.srcObject.getTracks();
      tracks.forEach((track) => track.stop());
    } catch (e) {
      routerTo("/home");
    }
  };

  return (
    <div>
      {askForUsername ? (
        <div>
          <h2>Enter into Lobby</h2>

          <TextField
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />

          <Button variant="contained" onClick={connect}>
            Connect
          </Button>

          <video ref={localVideoRef} autoPlay muted />
        </div>
      ) : (
        <div className={styles.meetVideoContainer}>
          {/* CHAT */}
          {showModal ? (
            <div className={styles.chatRoom}>
              <div className={styles.chatContainer}>
                <h2>Chat</h2>

                <div className={styles.chattingDisplay}>
                  {messages.length > 0 ? (
                    messages.map((item, index) => (
                      <div key={index} style={{ marginBottom: "20px" }}>
                        <p style={{ fontWeight: "bold" }}>
                          {item.sender}
                        </p>
                        <p>{item.data}</p>
                      </div>
                    ))
                  ) : (
                    <p>No Messages Yet</p>
                  )}
                </div>

                <div className={styles.chattingArea}>
                  <TextField
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    label="Enter your chat"
                    variant="outlined"
                    fullWidth
                  />
                  <Button variant="contained" onClick={sendMessage}>
                    Send
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {/* CONTROLS */}
          <div className={styles.buttonContainers}>
            <IconButton onClick={handleVideo} style={{ color: "white" }}>
              {video ? <VideocamIcon /> : <VideocamOffIcon />}
            </IconButton>

            <IconButton onClick={handleEndCall} style={{ color: "red" }}>
              <CallEndIcon />
            </IconButton>

            <IconButton onClick={handleAudio} style={{ color: "white" }}>
              {audio ? <MicIcon /> : <MicOffIcon />}
            </IconButton>

            {screenAvailable && (
              <IconButton onClick={handleScreen} style={{ color: "white" }}>
                {screen ? <ScreenShareStopIcon /> : <ScreenShareIcon />}
              </IconButton>
            )}

            <Badge badgeContent={newMessages} color="secondary">
              <IconButton
                onClick={() => setModal(!showModal)}
                style={{ color: "white" }}
              >
                <ChatIcon />
              </IconButton>
            </Badge>
          </div>

          {/* LOCAL VIDEO */}
          <video
            className={styles.meetUserVideo}
            ref={localVideoRef}
            autoPlay
            muted
          />

          {/* REMOTE VIDEOS */}
          <div className={styles.conferenceView}>
            {videos.map((video) => (
              <div key={video.socketId}>
                <h3>{video.socketId}</h3>
                <video
                  autoPlay
                  ref={(ref) => {
                    if (ref && video.stream) {
                      ref.srcObject = video.stream;
                    }
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}





// import React, { useState, useRef, useEffect } from "react";
// import "../styles/videocomponent.css";
// import { Button, TextField, Box } from "../utils/mui";
// import { io } from "socket.io-client";
// import styles from "../styles/videocomponent.css"

// const server_url = "http://localhost:8000";

// var connections = {};

// const peerConfigConnections = {
//   iceServers: [
//     {
//       "urls": "stun:stun.l.google.com:19302",
//     },
//   ],
// };

// export default function VideoMeetComponent() {
//   var socketRef = useRef();
//   let socketIdRef = useRef();

//   let localVideoRef = useRef();

//   let [videoAvailable, setVideoAvailable] = useState(true);

//   let [audioAvailable, setAudioAvailable] = useState(true);

//   let [video, setVideo] = useState([]);
//   let [audio, setAudio] = useState();

//   let [screen, setScreen] = useState();

//   let [showModal, setModal] = useState();

//   let [screenAvailable, setScreenAvailable] = useState();

//   let [messages, setMessages] = useState([]);

//   let [newMessages, setNewMessages] = useState(0);

//   let [askForUsername, setAskForUsername] = useState(true);

//   let [username, setUsername] = useState("");

//   const videoRef = useRef([]);

//   let [videos, setVideos] = useState([]);

//   // if(isChrome() === false){

//   // } todo

//   useEffect(() => {
//     console.log("HELLO");
//     getPermissions();
//   });

//   const getPermissions = async () => {
//     try {
//       const videoPermission = await navigator.mediaDevices.getUserMedia({
//         video: true,
//       });
//       if (videoPermission) {
//         setVideoAvailable(true);
//         console.log("Video permission granted");
//       } else {
//         setVideoAvailable(false);
//         console.log("Video permission denied");
//       }

//       const audioPermission = await navigator.mediaDevices.getUserMedia({
//         audio: true,
//       });
//       if (audioPermission) {
//         setAudioAvailable(true);
//         console.log("Audio permission granted");
//       } else {
//         setAudioAvailable(false);
//         console.log("Audio permission denied");
//       }

//       if (navigator.mediaDevices.getDisplayMedia) {
//         setScreenAvailable(true);
//       } else {
//         setScreenAvailable(false);
//       }

//       if (videoAvailable || audioAvailable) {
//         const userMediaStream = await navigator.mediaDevices.getUserMedia({
//           video: videoAvailable,
//           audio: audioAvailable,
//         });
//         if (userMediaStream) {
//           window.localStream = userMediaStream;
//           if (localVideoRef.current) {
//             localVideoRef.current.srcObject = userMediaStream;
//           }
//         }
//       }
//     } catch (err) {
//       console.log(err);
//     }
//   };

//   let getUserMediaSuccess = (stream) => {
//     try {
//       window.localStream.getTracks().forEach((track) => track.stop());
//     } catch (e) {
//       console.log(e);
//     }

//     window.localStream = stream;
//     localVideoRef.current.srcObject = stream;
//     for (let id in connections) {
//       if (id === socketIdRef.current) continue;
//       connections[id].addStream(window.localStream);
//       connections[id].createOffer().then((description) => {
//         connections[id]
//           .setLocalDescription(description)
//           .then(() => {
//             socketIdRef.current.emit(
//               "signal",
//               id,
//               JSON.stringify({ sdp: connections[id].localDescription })
//             );
//           })
//           .catch((e) => console.log(e));
//       })
//     }
//     stream.getTracks().forEach(track => track.onended = () => {
//         setScreen(false)

//         try {
//             let tracks = localVideoRef.current.srcObject.getTracks()
//             tracks.forEach(track => track.stop())
//         } catch (e) { console.log(e) }

//         for(let id in  connections) {
//             connections[id].addStream(window.localStream)
//             connections[id].createOffer().then((description) => {
//                 connections[id].setLocalDescription(description)
//                 .then(() => {
//                     socketRef.current.emit("signal", id, JSON.stringify({"sdp": connections[id].localDescription}))
//                 }).catch(e => console.log(e))
//             })
//         }

//     })
//   };

//   let silence = () => {
//     let ctx = new AudioContext()
//     let oscillator = ctx.createOscillator();
//     let dst = oscillator.connect(ctx.createMediaStreamDestination());
//     oscillator.start();
//     ctx.resume()
//     return Object.assign(dst.stream.getAudioTracks()[0], { enabled: false })
//   }

//   let black = ({ width = 640, height = 480 } = {}) => {
//     let canvas = Object.assign(document.createElement("canvas"), { width, height })
//     canvas.getContext('2d').fillRect(0, 0, width, height)
//     let stream = canvas.captureStream()
//     return Object.assign(stream.getVideoTracks()[0], { enabled: false })
// }

//   let getUserMedia = () => {
//     if ((video && videoAvailable) || (audio && audioAvailable)) {
//       navigator.mediaDevices
//         .getUserMedia({ video: video, audio: audio })
//         .then(() => {})
//         .then((stream) => {})
//         .catch((e) => console.log(e));
//     } else {
//       try {
//         let tracks = localVideoRef.current.srcObject.getTracks();
//         tracks.forEach((track) => track.stop());
//       } catch (e) {}
//     }
//   };

//   useEffect(() => {
//     if (video !== undefined && audio !== undefined) {
//       getUserMedia();
//     }
//   }, [audio, video]);

//   let gotMessageFromServer = (fromId, message) => {
//     var signal = JSON.parse(message);
//     if (fromId !== socketIdRef.current) {
//       if (signal.sdp) {
//         connections[fromId]
//           .setRemoteDescription(new RTCSessionDescription(signal.sdp))
//           .then(() => {
//             if (signal.sdp.type === "offer") {
//               connections[fromId]
//                 .createAnswer()
//                 .then((description) => {
//                   connections[fromId]
//                     .setLocalDescription(description)
//                     .then(() => {
//                       socketIdRef.current.emit(
//                         "signal",
//                         fromId,
//                         JSON.stringify({
//                           sdp: connections[fromId].localDescription,
//                         })
//                       );
//                     })
//                     .catch((e) => console.log(e));
//                 })
//                 .catch((e) => console.log(e));
//             }
//           })
//           .catch((e) => console.log(e));
//       }
//       if (signal.ice) {
//         connections[fromId]
//           .addIceCandidate(new RTCIceCandidate(signal.ice))
//           .catch((e) => console.log(e));
//       }
//     }
//   };

//   let addMessage = () => {};

//   let connectToSocketServer = () => {
//     socketRef.current = io.connect(server_url, { secure: false });
//     socketRef.current.on("signal", gotMessageFromServer);
//     socketRef.current.on("connect", () => {
//       socketRef.current.emit("join-call", window.location.href);
//       socketIdRef.current = socketRef.current.id;
//       socketRef.current.on("chat-message", addMessage);
//       socketRef.current.on("user-left", (id) => {
//         setVideo((videos) => videos.filter((video) => video.socketId !== id));
//       });

//       socketRef.current.on("user-joined", (id, clients) => {
//         clients.forEach((socketListId) => {
//           connections[socketListId] = new RTCPeerConnection(
//             peerConfigConnections
//           );
//           connections[socketListId].onicecandidate = (event) => {
//             if (event.candidate !== null) {
//               socketRef.current.emit(
//                 "signal",
//                 socketListId,
//                 JSON.stringify({ ice: event.candidate })
//               );
//             }
//           };

//           connections[socketListId].onadstream = (event) => {
//             let videoExists = videoRef.current.find(
//               (video) => video.socketId === socketListId
//             );
//             if (videoExists) {
//               setVideos((videos) => {
//                 const updatedVideos = videos.map((video) =>
//                   video.socketId === socketListId
//                     ? { ...video, stream: event.stream }
//                     : video
//                 );
//                 videoRef.current = updatedVideos;
//                 return updatedVideos;
//               });
//             } else {
//               let newVideo = {
//                 socketId: socketListId,
//                 stream: event.stream,
//                 autoPlay: true,
//                 playsinline: true,
//               };

//               setVideos((videos) => {
//                 const updatedVideos = [...videos, newVideo];
//                 videoRef.current = updatedVideos;
//                 return updatedVideos;
//               });
//             }
//           };
//           if (window.localSteam !== undefined && window.localStream !== null) {
//             connections[socketListId].addStream(window.localStream);
//           } else {
//             let blackSilence = (...args) => new MediaStream([black(...args), silence()]);
//             window.localStream = blackSilence();
//             connections[socketListId].addStream(window.localStream);
//           }
//         });
//         if (id === socketIdRef.current) {
//           for (let id2 in connections) {
//             if (id2 === socketIdRef.current) continue;
//             try {
//               connections[id2].addStream(window.localStream);
//             } catch (e) {}
//             connections[id2].createOffer().then((description) => {
//               connections[id2]
//                 .setLocalDescription(description)
//                 .then(() => {
//                   socketRef.current.emit(
//                     "signal",
//                     id2,
//                     JSON.stringify({ sdp: connections[id2].localDescription })
//                   );
//                 })
//                 .catch((e) => console.log(e));
//             });
//           }
//         }
//       });
//     });
//   };

//   let getMedia = () => {
//     setVideo(videoAvailable);
//     setAudio(audioAvailable);

//     connectToSocketServer();
//   };

//   let connect = () => {
//     setAskForUsername(false);
//     getMedia();
//   };

//   return (
//     <div>
//       {askForUsername === true ? (
//         <div>
//           <h2>Enter into Lobby </h2>
//           <TextField
//             id="outlined-basic"
//             label="Outlined"
//             value={username}
//             onChange={(e) => setUsername(e.target.value)}
//             variant="outlined"
//           />
//           <Button variant="contained" onClick={connect}>
//             Connect
//           </Button>

//           <div>
//             <video ref={localVideoRef} autoPlay muted></video>
//           </div>
//         </div>
//       ) : (
//         <div className={styles.meetVideoContainer}>
//             <video className='meetUserVideo' ref={localVideoRef} autoPlay muted></video>
//             {videos.map((video) => (
//                 <div key={video.socketId}>
//                     <h2>{video.socketId}</h2>
//                     <video data-socket={video.socketId} ref={ref => {
//                         if(ref && video.stream) {
//                             ref.srcObject = video.stream;
//                         }
//                     }} autoPlay
//                     ></video>
//                 </div>
//             ))}

//         </div>
//     )}
//     </div>
//   );
// }
