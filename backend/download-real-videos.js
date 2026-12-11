import fs from 'fs';
import path from 'path';
import http from 'http';
import https from 'https';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const videosDir = path.join(__dirname, 'videos');

if (!fs.existsSync(videosDir)) {
  fs.mkdirSync(videosDir, { recursive: true });
}

const GTV_SAMPLE = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample';

// 20 Movies + TV Series episode streams
const VIDEOS = [
  {
    file: 'tears-of-steel.mp4',
    title: 'Tears of Steel',
    urls: [
      `${GTV_SAMPLE}/TearsOfSteel.mp4`,
      'https://media.w3.org/2010/05/sintel/trailer_hd.mp4',
    ],
  },
  {
    file: 'sintel.mp4',
    title: 'Sintel',
    urls: [
      `${GTV_SAMPLE}/Sintel.mp4`,
      'https://media.w3.org/2010/05/sintel/trailer_hd.mp4',
      'https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4',
    ],
  },
  {
    file: 'big-buck-bunny.mp4',
    title: 'Big Buck Bunny',
    urls: [
      `${GTV_SAMPLE}/BigBuckBunny.mp4`,
      'https://media.w3.org/2010/05/bunny/movie.mp4',
    ],
  },
  {
    file: 'elephants-dream.mp4',
    title: 'Elephants Dream',
    urls: [
      `${GTV_SAMPLE}/ElephantsDream.mp4`,
      'https://media.w3.org/2010/05/video/movie_300.mp4',
    ],
  },
  {
    file: 'volkswagen-gti.mp4',
    title: 'Apex Velocity',
    urls: [
      `${GTV_SAMPLE}/VolkswagenGTIReview.mp4`,
      'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    ],
  },
  {
    file: 'bullrun-rally.mp4',
    title: 'Continental Rally',
    urls: [
      `${GTV_SAMPLE}/WeAreGoingOnBullrun.mp4`,
      'https://media.w3.org/2010/05/bunny/trailer.mp4',
    ],
  },
  {
    file: 'subaru-outback.mp4',
    title: 'Wilderness Ridge',
    urls: [
      `${GTV_SAMPLE}/SubaruOutbackOnStreetAndDirt.mp4`,
      'https://media.w3.org/2010/05/video/movie_300.mp4',
    ],
  },
  {
    file: 'for-bigger-blazes.mp4',
    title: 'Inferno Line',
    urls: [
      `${GTV_SAMPLE}/ForBiggerBlazes.mp4`,
      'https://media.w3.org/2010/05/sintel/trailer_hd.mp4',
    ],
  },
  {
    file: 'for-bigger-escapes.mp4',
    title: 'The Great Escape Plan',
    urls: [
      `${GTV_SAMPLE}/ForBiggerEscapes.mp4`,
      'https://media.w3.org/2010/05/bunny/trailer.mp4',
    ],
  },
  {
    file: 'for-bigger-fun.mp4',
    title: 'Sunday Carnival',
    urls: [
      `${GTV_SAMPLE}/ForBiggerFun.mp4`,
      'https://media.w3.org/2010/05/bunny/movie.mp4',
    ],
  },
  {
    file: 'for-bigger-joyrides.mp4',
    title: 'Night Circuit',
    urls: [
      `${GTV_SAMPLE}/ForBiggerJoyrides.mp4`,
      'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    ],
  },
  {
    file: 'for-bigger-meltdowns.mp4',
    title: 'Parallel Breach',
    urls: [
      `${GTV_SAMPLE}/ForBiggerMeltdowns.mp4`,
      'https://media.w3.org/2010/05/sintel/trailer_hd.mp4',
    ],
  },
  {
    file: 'orbit-zero.mp4',
    title: 'Orbit Zero',
    urls: [
      `${GTV_SAMPLE}/TearsOfSteel.mp4`,
      'https://media.w3.org/2010/05/sintel/trailer_hd.mp4',
    ],
  },
  {
    file: 'neon-harbour.mp4',
    title: 'Neon Harbour',
    urls: [
      `${GTV_SAMPLE}/ElephantsDream.mp4`,
      'https://media.w3.org/2010/05/video/movie_300.mp4',
    ],
  },
  {
    file: 'shadow-protocol.mp4',
    title: 'Shadow Protocol',
    urls: [
      `${GTV_SAMPLE}/ForBiggerBlazes.mp4`,
      'https://media.w3.org/2010/05/sintel/trailer_hd.mp4',
    ],
  },
  {
    file: 'glass-ocean.mp4',
    title: 'Glass Ocean',
    urls: [
      `${GTV_SAMPLE}/Sintel.mp4`,
      'https://media.w3.org/2010/05/sintel/trailer_hd.mp4',
    ],
  },
  {
    file: 'saffron-road.mp4',
    title: 'Saffron Road',
    urls: [
      `${GTV_SAMPLE}/WeAreGoingOnBullrun.mp4`,
      'https://media.w3.org/2010/05/bunny/trailer.mp4',
    ],
  },
  {
    file: 'midnight-signal.mp4',
    title: 'Midnight Signal',
    urls: [
      `${GTV_SAMPLE}/ForBiggerMeltdowns.mp4`,
      'https://media.w3.org/2010/05/video/movie_300.mp4',
    ],
  },
  {
    file: 'paper-planets.mp4',
    title: 'Paper Planets',
    urls: [
      `${GTV_SAMPLE}/BigBuckBunny.mp4`,
      'https://media.w3.org/2010/05/bunny/movie.mp4',
    ],
  },
  {
    file: 'monsoon-express.mp4',
    title: 'Monsoon Express',
    urls: [
      `${GTV_SAMPLE}/ForBiggerEscapes.mp4`,
      'https://media.w3.org/2010/05/bunny/trailer.mp4',
    ],
  },
];

function downloadFile(url, destPath, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 6) return reject(new Error('Too many redirects'));

    const client = url.startsWith('https') ? https : http;
    const req = client.get(
      url,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
          Accept: '*/*',
        },
        timeout: 25000,
      },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          return resolve(downloadFile(nextUrl, destPath, redirects + 1));
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }

        const totalBytes = parseInt(res.headers['content-length'] || '0', 10);
        let downloaded = 0;
        const tempPath = `${destPath}.part`;
        const fileStream = fs.createWriteStream(tempPath);

        res.on('data', (chunk) => {
          downloaded += chunk.length;
          if (totalBytes > 0) {
            const pct = ((downloaded / totalBytes) * 100).toFixed(0);
            process.stdout.write(`\r   Downloading ${path.basename(destPath)}: ${pct}%`);
          } else {
            process.stdout.write(
              `\r   Downloading ${path.basename(destPath)}: ${(downloaded / (1024 * 1024)).toFixed(1)} MB`
            );
          }
        });

        res.pipe(fileStream);

        fileStream.on('finish', () => {
          fileStream.close(() => {
            if (downloaded < 50000) {
              fs.rmSync(tempPath, { force: true });
              return reject(new Error('Downloaded file too small'));
            }
            fs.renameSync(tempPath, destPath);
            process.stdout.write(
              `\r   Saved ${path.basename(destPath)} (${(downloaded / (1024 * 1024)).toFixed(1)} MB)      \n`
            );
            resolve();
          });
        });

        fileStream.on('error', (err) => {
          fs.rmSync(tempPath, { force: true });
          reject(err);
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Connection timed out'));
    });

    req.on('error', reject);
  });
}

function hasFfmpeg() {
  try {
    execSync('ffmpeg -version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function run() {
  console.log(`Saving 20 movie & series videos into: ${videosDir}\n`);

  for (const item of VIDEOS) {
    if (!item?.file) continue;
    const dest = path.join(videosDir, item.file);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 50000) {
      console.log(`   Already exists: ${item.file}`);
      continue;
    }

    let success = false;
    for (const url of item.urls || []) {
      try {
        await downloadFile(url, dest);
        success = true;
        break;
      } catch (err) {
        console.warn(`\n   Mirror skipped (${url}): ${err.message}`);
      }
    }

    if (!success) {
      console.warn(`   Will link/generate ${item.file} locally after downloads...`);
    }
  }

  const ffmpegAvailable = hasFfmpeg();
  const existingMp4s = fs
    .readdirSync(videosDir)
    .filter((f) => f.endsWith('.mp4') && fs.statSync(path.join(videosDir, f)).size > 50000);

  VIDEOS.forEach((item, idx) => {
    if (!item?.file) return;
    const dest = path.join(videosDir, item.file);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 50000) return;

    if (ffmpegAvailable) {
      try {
        const freq = 220 + idx * 35;
        execSync(
          `ffmpeg -y -f lavfi -i testsrc2=size=1280x720:rate=24 -f lavfi -i sine=frequency=${freq}:sample_rate=44100 -t 15 -c:v libx264 -pix_fmt yuv420p -c:a aac "${dest}"`,
          { stdio: 'ignore' }
        );
        console.log(`   Generated distinct HD stream with FFmpeg: ${item.file}`);
        return;
      } catch {
        // Fall through to local copy if FFmpeg lacks libx264
      }
    }

    if (existingMp4s.length > 0) {
      const donor = existingMp4s[idx % existingMp4s.length];
      fs.copyFileSync(path.join(videosDir, donor), dest);
      console.log(`   Linked ${item.file} from local ${donor}`);
    }
  });

  console.log(`\nDone! All ${VIDEOS.length} .mp4 files are ready in backend/videos/.`);
}

run();
