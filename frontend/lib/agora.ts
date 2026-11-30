'use client';
import type AgoraRTC from 'agora-rtc-sdk-ng';
import type { IAgoraRTCClient, IMicrophoneAudioTrack, IAgoraRTCRemoteUser } from 'agora-rtc-sdk-ng';

// Export type alias for use in pages
export type IAgoraRTCClientType = IAgoraRTCClient;

let AgoraRTCInstance: typeof AgoraRTC | null = null;
let rtcClient: IAgoraRTCClient | null = null;
let localMicTrack: IMicrophoneAudioTrack | null = null;
let audioLevelInterval: ReturnType<typeof setInterval> | null = null;

async function getAgoraRTC(): Promise<typeof AgoraRTC> {
  if (!AgoraRTCInstance) {
    AgoraRTCInstance = (await import('agora-rtc-sdk-ng')).default;
  }
  return AgoraRTCInstance;
}

export async function initRTC(
  appId: string,
  channel: string,
  uid: number,
  token: string,
  onUserPublished: (user: IAgoraRTCRemoteUser, mediaType: 'audio' | 'video') => void,
  onUserUnpublished: (user: IAgoraRTCRemoteUser) => void,
  onAudioLevel: (uid: number, level: number) => void,
  onConnectionStateChange?: (curState: string, revState: string, reason?: string) => void,
): Promise<IAgoraRTCClient> {
  const AgoraRTC = await getAgoraRTC();
  AgoraRTC.setLogLevel(3); // warn only
  
  const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
  rtcClient = client;

  if (onConnectionStateChange) {
    client.on('connection-state-change', (curState, revState, reason) => {
      onConnectionStateChange(curState, revState, reason);
    });
  }
  
  client.on('user-published', async (user, mediaType) => {
    if (mediaType !== 'audio' && mediaType !== 'video') return;
    try {
      await client.subscribe(user, mediaType);
      if (mediaType === 'audio') {
        user.audioTrack?.play();
      }
      onUserPublished(user, mediaType);
    } catch (err) {
      console.error('Failed to subscribe to user:', err);
    }
  });
  
  client.on('user-unpublished', onUserUnpublished);
  
  await client.join(appId, channel, token, uid);
  
  localMicTrack = await AgoraRTC.createMicrophoneAudioTrack();
  await client.publish([localMicTrack]);
  
  // Audio level monitoring
  audioLevelInterval = setInterval(() => {
    const levels = client.getRemoteAudioStats();
    Object.entries(levels).forEach(([uidStr, stats]) => {
      onAudioLevel(parseInt(uidStr), (stats as any).receiveLevel ?? 0);
    });
  }, 100);
  
  return client;
}

export async function toggleMic(): Promise<boolean> {
  if (!localMicTrack) return false;
  const isMuted = localMicTrack.muted;
  await localMicTrack.setMuted(!isMuted);
  return !isMuted;
}

export async function teardownRTC(): Promise<void> {
  if (audioLevelInterval) {
    clearInterval(audioLevelInterval);
    audioLevelInterval = null;
  }
  if (localMicTrack) {
    localMicTrack.stop();
    localMicTrack.close();
    localMicTrack = null;
  }
  if (rtcClient) {
    await rtcClient.leave();
    rtcClient = null;
  }
}

export async function getAudioInputDevices(): Promise<MediaDeviceInfo[]> {
  const AgoraRTC = await getAgoraRTC();
  return AgoraRTC.getMicrophones();
}

export async function testMicAccess(): Promise<boolean> {
  try {
    const AgoraRTC = await getAgoraRTC();
    const track = await AgoraRTC.createMicrophoneAudioTrack();
    track.stop();
    track.close();
    return true;
  } catch (e) {
    return false;
  }
}
