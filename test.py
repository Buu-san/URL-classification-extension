import joblib

tfidf     = joblib.load("model/tfidf.joblib")
svm       = joblib.load("model/svd.joblib")
xgb_model = joblib.load("model/CatBoost_phrase3.joblib")

print(xgb_model.n_features_in_) 
