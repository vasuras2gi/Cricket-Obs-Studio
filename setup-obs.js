const fs = require('fs');
const path = require('path');
const os = require('os');

const projectDir = __dirname;
const audioTargetDir = path.join(projectDir, 'server', 'public', 'audio');

// Auto-create server/public/audio and copy crowd*.mp3 if placed in root folder
fs.mkdirSync(audioTargetDir, { recursive: true });
const requiredTracks = ['crowd.mp3', 'crowd1.mp3', 'crowd2.mp3', 'crowd4.mp3'];
requiredTracks.forEach((file) => {
  const dest = path.join(audioTargetDir, file);
  const rootSrc = path.join(projectDir, file);
  if (!fs.existsSync(dest) && fs.existsSync(rootSrc)) {
    fs.copyFileSync(rootSrc, dest);
    console.log(`[AUTO-COPY] ${file} -> server/public/audio/${file}`);
  }
  if (!fs.existsSync(dest)) {
    console.log(`[WARNING] Missing audio file: server/public/audio/${file}`);
  }
});

const obsScenesDir = path.join(
  process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
  'obs-studio',
  'basic',
  'scenes'
);

const sceneCollection = {
  current_scene: 'Cricket Live Studio',
  current_program_scene: 'Cricket Live Studio',
  scene_order: [{ name: 'Cricket Live Studio' }],
  name: 'Cricket Broadcast Studio',

  // Global Audio Devices (Audio Mixer me Mic/Aux aur Desktop Audio)
  DesktopAudioDevice1: {
    name: 'Desktop Audio',
    id: 'wasapi_output_capture',
    versioned_id: 'wasapi_output_capture',
    volume: 1.0,
    muted: false,
    settings: { device_id: 'default' }
  },
  AuxAudioDevice1: {
    name: 'Mic/Aux',
    id: 'wasapi_input_capture',
    versioned_id: 'wasapi_input_capture',
    volume: 1.0,
    muted: false,
    settings: { device_id: 'default' }
  },

  sources: [
    {
      name: 'Cricket Live Studio',
      id: 'scene',
      versioned_id: 'scene',
      settings: {
        id_counter: 3,
        custom_size: false,
        items: [
          {
            name: 'CrowdAudio',
            id: 1,
            visible: true,
            pos: { x: 0, y: 0 },
            scale: { x: 1, y: 1 },
            bounds_type: 0
          },
          {
            name: 'Standard Overlay',
            id: 2,
            visible: false,
            pos: { x: 0, y: 0 },
            scale: { x: 1, y: 1 },
            bounds_type: 0
          },
          {
            name: 'Master Pro Board',
            id: 3,
            visible: true,
            pos: { x: 0, y: 0 },
            scale: { x: 1, y: 1 },
            bounds_type: 0
          }
        ]
      }
    },
    {
      name: 'Master Pro Board',
      id: 'browser_source',
      versioned_id: 'browser_source',
      settings: {
        url: 'http://localhost:5000/pro',
        width: 1920,
        height: 1080,
        fps_custom: true,
        fps: 60,
        shutdown: true,
        restart_when_active: false
      }
    },
    {
      name: 'Standard Overlay',
      id: 'browser_source',
      versioned_id: 'browser_source',
      settings: {
        url: 'http://localhost:5000/overlay',
        width: 1920,
        height: 1080,
        fps_custom: true,
        fps: 60,
        shutdown: true,
        restart_when_active: false
      }
    },
    {
      name: 'CrowdAudio',
      id: 'browser_source',
      versioned_id: 'browser_source',
      volume: 0.45, // Base crowd bed level (~ -7 dB)
      muted: false,
      monitoring_type: 2, // 2 = Monitor and Output (speakers + stream dono me sunai dega)
      settings: {
        url: 'http://localhost:5000/crowd-player.html',
        width: 100,
        height: 100,
        reroute_audio: true,
        shutdown: false,
        restart_when_active: true
      },
      filters: [
        {
          name: 'Auto Ducking (Mic)',
          id: 'compressor_filter',
          versioned_id: 'compressor_filter',
          enabled: true,
          settings: {
            ratio: 2.3,          // ~60% down (-8 dB cut) -> 40% crowd sound bachega
            threshold: -28.0,    // Normal speaking voice par trigger hoga
            attack_time: 25,     // 25ms smooth dip (bina harsh cut ke)
            release_time: 850,   // Chup hone ke 0.85 sec baad smooth wapas tej
            output_gain: 0.0,
            sidechain_source: 'Mic/Aux'
          }
        }
      ]
    }
  ]
};

const localBackup = path.join(projectDir, 'Cricket_Broadcast_Studio.json');
fs.writeFileSync(localBackup, JSON.stringify(sceneCollection, null, 2));

if (fs.existsSync(obsScenesDir)) {
  const targetFile = path.join(obsScenesDir, 'Cricket_Broadcast_Studio.json');
  fs.writeFileSync(targetFile, JSON.stringify(sceneCollection, null, 2));
  console.log('[OK] OBS Scene Collection updated (60% Mic Ducking / 40% Crowd Remaining)!');
} else {
  console.log('[INFO] OBS folder not found. Backup saved as Cricket_Broadcast_Studio.json');
}