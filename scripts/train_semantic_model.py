"""Train an unsupervised TF-IDF + LSA retrieval model on the fixed CORDIS corpus.
Optional training dependencies only: pip install -r requirements-ml.txt
No partner relevance labels, success labels or synthetic labels are used.
"""
import base64
import hashlib
import json
from datetime import date
from pathlib import Path

import numpy as np
import sklearn
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

ROOT = Path(__file__).resolve().parents[1]
SEED = 42
DIMENSIONS = 64


def encoded(values):
    return base64.b64encode(np.asarray(values, dtype='<f4').tobytes()).decode('ascii')


def train():
    source = ROOT / 'data/matcher-corpus.json'
    data = json.loads(source.read_text())
    projects = data['projects']
    extra = [[] for _ in projects]
    for term, indices in data['index'].items():
        for pi in indices:
            extra[pi].append(term)
    texts = [p['title'] + ' ' + p['objective'] + ' ' + ' '.join(sorted(extra[i]))
             for i, p in enumerate(projects)]
    vectorizer = TfidfVectorizer(strip_accents='unicode', lowercase=True,
                                token_pattern=r'(?u)\b[a-z]{3,}\b',
                                stop_words=data['stopWords'], sublinear_tf=True,
                                min_df=3, max_df=0.95, max_features=12000)
    matrix = vectorizer.fit_transform(texts)
    svd = TruncatedSVD(n_components=DIMENSIONS, n_iter=10, random_state=SEED)
    vectors = normalize(svd.fit_transform(matrix)).astype('<f4')
    vocab = vectorizer.get_feature_names_out().tolist()
    model_id = 'cordis-lsa64-' + hashlib.sha256(source.read_bytes()).hexdigest()[:12]
    metadata = {
        'id': model_id, 'algorithm': 'TF-IDF + TruncatedSVD (latent semantic analysis)',
        'trainingType': 'Unsupervised; no partner relevance or grant outcome labels',
        'trainedDate': date.today().isoformat(), 'corpusRetrievedDate': data['metadata']['retrievedDate'],
        'corpusSHA256': hashlib.sha256(source.read_bytes()).hexdigest(),
        'projects': len(projects), 'vocabulary': len(vocab), 'dimensions': DIMENSIONS,
        'randomSeed': SEED, 'scikitLearnVersion': sklearn.__version__, 'numpyVersion': np.__version__,
        'textFields': 'title + objective + one occurrence of each indexed title/objective/keyword/EuroSciVoc term',
        'tfidf': {'sublinearTF': True, 'smoothIDF': True, 'minDF': 3, 'maxDF': 0.95, 'maxFeatures': 12000},
        'retrieval': {'minimumCosine': 0.15, 'maximumProjects': 200},
        'explainedVarianceRatio': float(svd.explained_variance_ratio_.sum()),
        'evaluation': 'Engineering checks only; recommendation quality not validated. No held-out suitability metrics.',
        'limitations': 'Learns corpus-specific word co-occurrence, not general language understanding. Ranking weights remain manually specified.'
    }
    model = {'metadata': metadata, 'projectIDs': [p['id'] for p in projects],
             'vocabulary': vocab, 'idf': encoded(vectorizer.idf_),
             'projection': encoded(svd.components_.T), 'projectVectors': encoded(vectors)}
    (ROOT / 'data/semantic-model.json').write_text(json.dumps(model, separators=(',', ':')))
    (ROOT / 'data/semantic-model-manifest.json').write_text(json.dumps(metadata, indent=2))
    # Deterministic reference fixture checks JS query vectorisation against scikit-learn.
    fixtures=[]
    for query in ['urban green spaces climate resilience', 'clinical health economic evaluation', 'zzzxxyyqq']:
        q = normalize(svd.transform(vectorizer.transform([query])))[0]
        scores = vectors @ q
        top = sorted(range(len(projects)), key=lambda i: (-float(scores[i]), i))[:5]
        fixtures.append({'query': query, 'top': [{'id': projects[i]['id'], 'cosine': float(scores[i])} for i in top],
                         'norm': float(np.linalg.norm(q))})
    (ROOT / 'data/semantic-test-fixtures.json').write_text(json.dumps(fixtures, indent=2))
    print(json.dumps(metadata, indent=2))
    print('Model size:', (ROOT / 'data/semantic-model.json').stat().st_size)


if __name__ == '__main__':
    train()
