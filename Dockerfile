FROM nginx:alpine
COPY index.html logo.svg /usr/share/nginx/html/
COPY img /usr/share/nginx/html/img
EXPOSE 80
