# Midterm Report: Personal Finance Dashboard + Credit-Risk Data Science Analysis

## 1. Introduction to the Dataset

Our group expanded the existing Personal Finance & Budget Dashboard with a reproducible data-science analysis using the **South German Credit** dataset from the UCI Machine Learning Repository. The dataset contains financial and credit characteristics such as duration, amount, savings status, age, housing, employment duration, and credit history.

In the original UCI file, `credit_risk` is coded as 0 = bad and 1 = good. During preprocessing, this project reverses the coding to 0 = good and 1 = bad so that precision, recall, and F1 score describe the model's ability to identify bad-risk cases.

- Source: UCI Machine Learning Repository
- Dataset: South German Credit
- UCI dataset ID: 573
- DOI: https://doi.org/10.24432/C5QG88
- Rows after cleaning: 1000
- Research question: Can financial and credit characteristics help classify good vs. bad credit risk?

## 2. Data Cleaning & Preprocessing Steps

- Duplicate records removed: 0
- Missing cells before cleaning: 0
- Invalid rows removed: 0
- Missing cells after cleaning: 0

The project uses three preprocessing techniques: feature engineering (`amount_per_month` and `age_group`), standard scaling for numeric variables, and one-hot encoding for categorical variables.

## 3. EDA & Key Insights

The script runs `info()`, `describe()`, mean, median, standard deviation, correlations, and class-balance analysis. After cleaning, the data contain 700 good-risk records and 300 bad-risk records. Bad-risk records represent approximately 30.0% of the cleaned data.

The project generates five visualizations: a histogram, boxplot, correlation heatmap, class-balance bar chart, and Random Forest feature-importance bar chart.

## 4. Model Building & Evaluation

Both models use the same stratified 75/25 train-test split.

### Logistic Regression

- Accuracy: 0.708
- Precision: 0.510
- Recall: 0.693
- F1 score: 0.588

### Random Forest

- Accuracy: 0.752
- Precision: 0.587
- Recall: 0.587
- F1 score: 0.587

The project reports four evaluation metrics, exceeding the requirement of two. Accuracy measures overall correctness. Precision measures how often predicted bad-risk records are actually bad risk. Recall measures how many actual bad-risk records the model detects. F1 balances precision and recall.

Based on F1 score in this run, **Logistic Regression** performed better overall. The strongest Random Forest features included: amount, amount_per_month, status_4, duration, age.

## 5. Conclusion

The final project combines the original Flask budget application with a full data-science pipeline. The dashboard demonstrates application development, while the analysis demonstrates acquisition, cleaning, preprocessing, EDA, visualization, two machine-learning algorithms, and evaluation.

The credit-risk models are an educational class exercise and should not be used to make real lending decisions.

## 6. References

- South German Credit [Dataset]. UCI Machine Learning Repository. https://doi.org/10.24432/C5QG88
- UCI dataset page: https://archive.ics.uci.edu/dataset/573/south+german+credit
- Grömping, U. (2019). *South German Credit Data: Correcting a Widely Used Data Set.*
- pandas, NumPy, matplotlib, seaborn, and scikit-learn documentation.
