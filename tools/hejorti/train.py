"""Tränar väckordet "Hej ORTI" för Paddan (microWakeWord), körs i GitHub Actions (.github/workflows/hejorti.yml).

Samma steg som microWakeWords basic_training_notebook.ipynb (Kevin Ahrendt, Apache-2.0), men på CPU och utan Colab:

  1. Röster:   syntetiska "Hej ORTI" från Piper. LibriTTS-generatorn (många engelska röster, fonetiska stavningar som
               låter som svenskans "hej orti") och de svenska Piper-rösterna (sv_SE). Körs i en egen miljö (venv gen/)
               eftersom piper-tts vill ha andra versioner än TensorFlow.
  2. Brus:     rumsklang (MIT RIR), AudioSet och Free Music Archive från Hugging Face, för blandning.
  3. Negativt: microWakeWords färdiga spektrogram för vanligt tal, middagsprat och tystnad.
     Svenska (2026-12-31): FLEURS sv_se (riktiga svenska inläsningar, CC BY 4.0) och syntetiska förväxlingar
     ("hej Marie", "hej på dig"). Den första modellen hade bara engelska exempel att säga nej till och väcktes av
     vanliga svenska hälsningar på tv:n. FLEURS testdel används aldrig här, bara för att mäta efteråt.
  4. Träning:  mixednet som i notebooken, sedan en kvantiserad streaming-modell (.tflite) som Paddan kör.

Ut: out/hej_orti.tflite och out/hej_orti.json (manifestet som ESPHome och appen läser) och out/resultat.txt.
Datat har blandade licenser: modellen är bara för personligt bruk (som notebooken skriver).
"""
import glob
import json
import os
import shutil
import subprocess
import sys

import numpy as np
import scipy.io.wavfile
import yaml

STEPS = int(os.environ.get('HEJORTI_STEPS', '20000'))
PER_PHRASE = int(os.environ.get('HEJORTI_SAMPLES', '400'))
GEN_PY = os.path.abspath('gen/bin/python')
GEN_ENV = dict(os.environ, PYTHONPATH=os.path.abspath('psg'))   # piper_train finns bara i repot
OUT = os.path.abspath('out')

# Fonetiska stavningar för LibriTTS-generatorn (engelska): svenskans "hej" låter som engelskans "hey".
ENGLISH = ['hey orti', 'hey ortee', 'hey orty']   # 'hay or tea' och 'hei orti' lät för olikt och gjorde ordet för brett
# Svenska röster: skrivet som det sägs.
SWEDISH = ['hej orti', 'hej, orti', 'hej ortii', 'hej årti', 'hej orti!']

# Det som INTE ska väcka: hälsningar och ord som liknar, så att hela "hej ORTI" krävs och inte bara "hej".
FORVAXLING_SV = ['hej', 'hej då', 'hejsan', 'hej hej', 'hej på dig', 'hej på er', 'hej allihop', 'hej allihopa', 'hej igen',
                 'hej Marie', 'hej Martin', 'hej Otto', 'hej Oskar', 'hej Olle', 'hej Olivia', 'hej Robert', 'hej Åsa',
                 'hej älskling', 'hej mamma', 'hej pappa', 'hej vart ska ni', 'hej hur mår du', 'hej och välkomna',
                 'hej Google', 'heja', 'okej', 'okej orkar ni', 'okej då', 'nej', 'nej då', 'nej orka', 'ej orten',
                 'partiet har orätt', 'det är partiet', 'nej sorti', 'artig', 'hej är du', 'hej åt er', 'förorten',
                 'i orten', 'hör ni', 'hej alla', 'hej vad heter du', 'säg hej', 'orti', 'norrut', 'fyrtio', 'hej Morten']
FORVAXLING_EN = ['hey Marie', 'hey Martin', 'hey there', 'hey party', 'hey sorry', 'hey Artie', 'okay', 'hey audrey',
                 'hey forty', 'hey google', 'hey you', 'say forty']


def sh(cmd, **kw):
    print('+', cmd if isinstance(cmd, str) else ' '.join(cmd), flush=True)
    subprocess.run(cmd, shell=isinstance(cmd, str), check=True, **kw)


def generate():
    out = 'generated_samples'
    if os.path.isdir(out) and len(glob.glob(out + '/*.wav')) > 100:
        return
    os.makedirs(out, exist_ok=True)
    n = 0
    for i, text in enumerate(ENGLISH):
        d = f'gen_en_{i}'
        sh([GEN_PY, '-m', 'piper_sample_generator', text, '--model', 'psg/models/en_US-libritts_r-medium.pt',
            '--max-samples', str(PER_PHRASE), '--batch-size', '50', '--max-speakers', '500',
            '--length-scales', '0.85', '1.0', '1.15', '--slerp-weights', '0.3', '0.5', '0.7', '--output-dir', d], env=GEN_ENV)
        for f in glob.glob(d + '/*.wav'):
            shutil.move(f, f'{out}/{n}.wav'); n += 1
    voices = sorted(glob.glob('voices/sv_SE-*.onnx'))
    for i, text in enumerate(SWEDISH):
        if not voices:
            break
        d = f'gen_sv_{i}'
        cmd = [GEN_PY, '-m', 'piper_sample_generator', text, '--max-samples', str(PER_PHRASE),
               '--length-scales', '0.8', '0.9', '1.0', '1.1', '1.25', '--output-dir', d]
        for v in voices:
            cmd += ['--model', v]
        sh(cmd, env=GEN_ENV)
        for f in glob.glob(d + '/*.wav'):
            shutil.move(f, f'{out}/{n}.wav'); n += 1
    print('Röstklipp:', n, flush=True)


def download_noise():
    import datasets
    from pathlib import Path
    from tqdm import tqdm

    if not os.path.isdir('mit_rirs'):
        os.mkdir('mit_rirs')
        rir = datasets.load_dataset('davidscripka/MIT_environmental_impulse_responses', split='train', streaming=True)
        for row in tqdm(rir):
            name = row['audio']['path'].split('/')[-1]
            scipy.io.wavfile.write(os.path.join('mit_rirs', name), 16000, (row['audio']['array'] * 32767).astype(np.int16))

    if not os.path.isdir('audioset_16k'):
        os.makedirs('audioset', exist_ok=True)
        # Filnamnen i AudioSet-repot har ändrats: hitta en tar med balanserade träningsklipp (bal_train) i listan.
        try:
            from huggingface_hub import list_repo_files
            files = [f for f in list_repo_files('agkphysics/AudioSet', repo_type='dataset') if 'bal_train' in f and f.endswith('.tar')]
            print('AudioSet-filer:', files[:12], flush=True)
            name = sorted(files)[len(files) // 2] if files else ''
            if name:
                sh(f'wget -q -O audioset/part.tar https://huggingface.co/datasets/agkphysics/AudioSet/resolve/main/{name}')
                sh('cd audioset && tar -xf part.tar && rm part.tar')
        except Exception as e:
            print('AudioSet hoppas över:', e, flush=True)
        os.mkdir('audioset_16k')
        ds = datasets.Dataset.from_dict({'audio': [str(i) for i in Path('audioset').glob('**/*.flac')]})
        ds = ds.cast_column('audio', datasets.Audio(sampling_rate=16000))
        for row in tqdm(ds):
            name = row['audio']['path'].split('/')[-1].replace('.flac', '.wav')
            scipy.io.wavfile.write(os.path.join('audioset_16k', name), 16000, (row['audio']['array'] * 32767).astype(np.int16))
        shutil.rmtree('audioset')

    if not os.path.isdir('fma_16k'):
        os.makedirs('fma', exist_ok=True)
        try:
            sh('wget -q -O fma/fma_xs.zip https://huggingface.co/datasets/mchl914/fma_xsmall/resolve/main/fma_xs.zip')
            sh('cd fma && unzip -q fma_xs.zip && rm fma_xs.zip')
        except Exception as e:
            print('FMA hoppas över:', e, flush=True)
        os.mkdir('fma_16k')
        ds = datasets.Dataset.from_dict({'audio': [str(i) for i in Path('fma').glob('**/*.mp3')]})
        ds = ds.cast_column('audio', datasets.Audio(sampling_rate=16000))
        for row in tqdm(ds):
            name = row['audio']['path'].split('/')[-1].replace('.mp3', '.wav')
            scipy.io.wavfile.write(os.path.join('fma_16k', name), 16000, (row['audio']['array'] * 32767).astype(np.int16))
        shutil.rmtree('fma')


def svenska():
    """Riktig svenska (FLEURS train och dev) och syntetiska förväxlingar, i egna mappar."""
    if not os.path.isdir('fleurs'):
        os.mkdir('fleurs')
        for sprak in ['sv_se', 'nb_no', 'da_dk']:   # grannspråken låter lika och ger fler röster
            sh(f'wget -q -O fleurs/a.tar.gz https://storage.googleapis.com/xtreme_translations/FLEURS102/{sprak}.tar.gz')
            sh('cd fleurs && tar -xzf a.tar.gz && rm a.tar.gz')
    ut = 'forvaxling'
    if os.path.isdir(ut):
        return
    os.mkdir(ut)
    n = 0
    voices = sorted(glob.glob('voices/sv_SE-*.onnx'))
    jobb = [(t, True) for t in FORVAXLING_SV if voices] + [(t, False) for t in FORVAXLING_EN]
    for i, (text, sv) in enumerate(jobb):
        d = f'gen_f_{i}'
        cmd = [GEN_PY, '-m', 'piper_sample_generator', text, '--max-samples', '60' if sv else '100',
               '--length-scales', '0.8', '0.9', '1.0', '1.1', '1.25', '--output-dir', d]
        if sv:
            for v in voices:
                cmd += ['--model', v]
        else:
            cmd += ['--model', 'psg/models/en_US-libritts_r-medium.pt', '--batch-size', '50', '--max-speakers', '500']
        sh(cmd, env=GEN_ENV)
        for f in glob.glob(d + '/*.wav'):
            shutil.move(f, f'{ut}/{n}.wav'); n += 1
    print('Förväxlingar:', n, flush=True)


def features():
    from microwakeword.audio.augmentation import Augmentation
    from microwakeword.audio.clips import Clips
    from microwakeword.audio.spectrograms import SpectrogramGeneration
    from mmap_ninja.ragged import RaggedMmap

    if os.path.isdir('generated_augmented_features/testing/wakeword_mmap'):
        return
    clips = Clips(input_directory='generated_samples', file_pattern='*.wav', max_clip_duration_s=None,
                  remove_silence=False, random_split_seed=10, split_count=0.1)
    bg = [d for d in ['fma_16k', 'audioset_16k'] if glob.glob(d + '/*.wav')]
    print('Bakgrundsljud:', bg, flush=True)
    augmenter = Augmentation(
        augmentation_duration_s=3.2,
        augmentation_probabilities={'SevenBandParametricEQ': 0.1, 'TanhDistortion': 0.1, 'PitchShift': 0.1,
                                    'BandStopFilter': 0.1, 'AddColorNoise': 0.1, 'AddBackgroundNoise': 0.75,
                                    'Gain': 1.0, 'RIR': 0.5} if bg else {'SevenBandParametricEQ': 0.1, 'TanhDistortion': 0.1, 'PitchShift': 0.1,
                                    'BandStopFilter': 0.1, 'AddColorNoise': 0.5, 'Gain': 1.0, 'RIR': 0.5},
        impulse_paths=['mit_rirs'], background_paths=bg,
        background_min_snr_db=-5, background_max_snr_db=10, min_jitter_s=0.195, max_jitter_s=0.205)
    for split in ['training', 'validation', 'testing']:
        out_dir = os.path.join('generated_augmented_features', split)
        os.makedirs(out_dir, exist_ok=True)
        name, rep, slide = {'training': ('train', 2, 10), 'validation': ('validation', 1, 10), 'testing': ('test', 1, 1)}[split]
        spec = SpectrogramGeneration(clips=clips, augmenter=augmenter, slide_frames=slide, step_ms=10)
        RaggedMmap.from_generator(out_dir=os.path.join(out_dir, 'wakeword_mmap'),
                                  sample_generator=spec.spectrogram_generator(split=name, repeat=rep),
                                  batch_size=100, verbose=True)

    def spara(ut, klipp, aug, split=None, repeat=1):
        os.makedirs(os.path.dirname(ut), exist_ok=True)
        spec = SpectrogramGeneration(clips=klipp, augmenter=aug, step_ms=10)
        RaggedMmap.from_generator(out_dir=ut, sample_generator=spec.spectrogram_generator(split=split, repeat=repeat),
                                  batch_size=100, verbose=True)

    forv = Clips(input_directory='forvaxling', file_pattern='*.wav', random_split_seed=10, split_count=0.1)
    for split, namn, rep in [('train', 'training', 4), ('validation', 'validation', 1), ('test', 'testing', 1)]:
        spara(f'svenska_forvaxling/{namn}/forv_mmap', forv, augmenter, split, rep)
    lang = Augmentation(augmentation_duration_s=None,
                        augmentation_probabilities={'SevenBandParametricEQ': 0.1, 'AddBackgroundNoise': 0.3 if bg else 0.0,
                                                    'Gain': 1.0, 'RIR': 0.5},
                        impulse_paths=['mit_rirs'], background_paths=bg, background_min_snr_db=0, background_max_snr_db=15)
    fl = lambda del_, sprak='sv_se': Clips(input_directory=f'fleurs/{sprak}/audio/{del_}', file_pattern='*.wav')
    spara('svenska_tal/training/fleurs_mmap', fl('train'), lang, repeat=4)
    spara('svenska_tal/training/norska_mmap', fl('train', 'nb_no'), lang)
    spara('svenska_tal/training/danska_mmap', fl('train', 'da_dk'), lang)
    spara('svenska_tal/validation_ambient/fleurs_mmap', fl('dev'), None)


def negatives():
    if os.path.isdir('negative_datasets/speech'):
        return
    os.makedirs('negative_datasets', exist_ok=True)
    root = 'https://huggingface.co/datasets/kahrendt/microwakeword/resolve/main/'
    for f in ['dinner_party.zip', 'dinner_party_eval.zip', 'no_speech.zip', 'speech.zip']:
        sh(f'wget -q -O negative_datasets/{f} {root}{f} && unzip -q negative_datasets/{f} -d negative_datasets && rm negative_datasets/{f}')


def train():
    config = {
        'window_step_ms': 10,
        'train_dir': 'trained_models/wakeword',
        'features': [
            {'features_dir': 'generated_augmented_features', 'sampling_weight': 5.0, 'penalty_weight': 1.0,
             'truth': True, 'truncation_strategy': 'truncate_start', 'type': 'mmap'},
            {'features_dir': 'svenska_forvaxling', 'sampling_weight': 6.0, 'penalty_weight': 1.0,
             'truth': False, 'truncation_strategy': 'truncate_start', 'type': 'mmap'},
            {'features_dir': 'svenska_tal', 'sampling_weight': 20.0, 'penalty_weight': 1.0,
             'truth': False, 'truncation_strategy': 'random', 'type': 'mmap'},
            {'features_dir': 'negative_datasets/speech', 'sampling_weight': 10.0, 'penalty_weight': 1.0,
             'truth': False, 'truncation_strategy': 'random', 'type': 'mmap'},
            {'features_dir': 'negative_datasets/dinner_party', 'sampling_weight': 10.0, 'penalty_weight': 1.0,
             'truth': False, 'truncation_strategy': 'random', 'type': 'mmap'},
            {'features_dir': 'negative_datasets/no_speech', 'sampling_weight': 5.0, 'penalty_weight': 1.0,
             'truth': False, 'truncation_strategy': 'random', 'type': 'mmap'},
            {'features_dir': 'negative_datasets/dinner_party_eval', 'sampling_weight': 0.0, 'penalty_weight': 1.0,
             'truth': False, 'truncation_strategy': 'split', 'type': 'mmap'},
        ],
        'training_steps': [STEPS, STEPS // 2],
        'positive_class_weight': [1, 1],
        'negative_class_weight': [20, 40],
        'learning_rates': [0.001, 0.0002],
        'batch_size': 128,
        'time_mask_max_size': [0], 'time_mask_count': [0], 'freq_mask_max_size': [0], 'freq_mask_count': [0],
        'eval_step_interval': 500,
        'clip_duration_ms': 1500,
        'target_minimization': 0.9,
        'minimization_metric': None,
        'maximization_metric': 'average_viable_recall',
    }
    with open('training_parameters.yaml', 'w') as f:
        yaml.dump(config, f)
    log = open(os.path.join(OUT, 'resultat.txt'), 'w')
    p = subprocess.Popen([sys.executable, '-m', 'microwakeword.model_train_eval',
                          '--training_config=training_parameters.yaml', '--train', '1', '--restore_checkpoint', '1',
                          '--test_tf_nonstreaming', '0', '--test_tflite_nonstreaming', '0',
                          '--test_tflite_nonstreaming_quantized', '0', '--test_tflite_streaming', '0',
                          '--test_tflite_streaming_quantized', '1', '--use_weights', 'best_weights',
                          'mixednet', '--pointwise_filters', '64,64,64,64', '--repeat_in_block', '1, 1, 1, 1',
                          '--mixconv_kernel_sizes', '[5], [7,11], [9,15], [23]', '--residual_connection', '0,0,0,0',
                          '--first_conv_filters', '32', '--first_conv_kernel_size', '5', '--stride', '3'],
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    for line in p.stdout:
        sys.stdout.write(line); sys.stdout.flush()
        if 'AUC' in line or 'Cutoff' in line or ('INFO:absl:Step #' in line and 'accuracy' in line):
            log.write(line)
    if p.wait() != 0:
        raise SystemExit('Träningen misslyckades')
    log.close()


def export():
    src = 'trained_models/wakeword/tflite_stream_state_internal_quant/stream_state_internal_quant.tflite'
    shutil.copy(src, os.path.join(OUT, 'hej_orti.tflite'))
    manifest = {
        'type': 'micro',
        'wake_word': 'Hej ORTI',
        'author': 'O.R.T.I. (tränad med microWakeWord i GitHub Actions)',
        'website': 'https://github.com/MrOrtiiz/my-tv',
        'model': 'hej_orti.tflite',
        'trained_languages': ['sv'],
        'version': 2,
        'micro': {'probability_cutoff': 0.94, 'feature_step_size': 10, 'sliding_window_size': 5,
                  'tensor_arena_size': 30000, 'minimum_esphome_version': '2024.7.0'},
    }
    with open(os.path.join(OUT, 'hej_orti.json'), 'w') as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    generate()
    download_noise()
    svenska()
    features()
    negatives()
    train()
    export()
    print('Klart:', os.listdir(OUT))
