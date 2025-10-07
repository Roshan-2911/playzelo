import moment from "moment-timezone";
const getIndiaTime = () => {
  return moment().tz("Asia/Kolkata").format('DD MMM YYYY hh:mm:ss A');
};

export default getIndiaTime;