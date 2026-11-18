import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import "./BookingForm.css";
import CreatableSelect from "react-select/creatable";
import { jwtDecode } from "jwt-decode";
import adminRoomImg from "../styles/AUM_0334.JPG";
import qaRoomImg from "../styles/QA_conference.jpg";
import qaTrainingImg from "../styles/QA_Training.jpg";
import TrainingImg from "../styles/training.jpeg";

import {
  Grid,
  Box,
  Paper,
  Typography,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  Card,
  CardMedia,
  CardContent,
  CardActionArea,
} from "@mui/material";

const BookingForm = () => {
  const [empName, setEmpName] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [email, setEmail] = useState("");
  const [cc, setCc] = useState([]);
  const [room, setRoom] = useState("");
  const [error, setError] = useState("");
  const [bookingConflict, setBookingConflict] = useState("");
  const [existingBookings, setExistingBookings] = useState([]);
  const [ma, setMa] = useState("");
  const [bookedBy, setBookedBy] = useState("");
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [showDetailsStep, setShowDetailsStep] = useState(false);
  const [meetingType, setMeetingType] = useState("");
  const [nameFetchError, setNameFetchError] = useState("");
  const [allEmployees, setAllEmployees] = useState([]);

  const handleChange = (e) => {
    let value = e.target.value.toUpperCase(); // always uppercase

    // Force to start with "AP" and allow only 4 digits after it
    if (value.startsWith("AP")) {
      value = value.slice(0, 6); // max 6 characters
      const suffix = value.slice(2);
      if (/^\d{0,4}$/.test(suffix)) {
        setEmployeeId(value);
      }
    } else if (value === "" || value === "A" || value === "AP") {
      setEmployeeId(value); // Allow typing "A" or "AP" initially
    }
  };
  const roomOptions = [
    {
      name: "Admin Conference Room",
      key: "Admin Conference Room",
      image: adminRoomImg,
    },
    {
      name: "QA Conference Room",
      image: qaRoomImg,
    },
    {
      name: "QA Training Room",
      image: qaTrainingImg,
    },
    {
      name: "Meeting Room 1",
      image: TrainingImg,
    },
    {
      name: "Meeting Room 2",
      image: TrainingImg,
    },
  ];

  const emailList = [
    {
      shortName: "Accounts Common",
      email: "Accounts.Common@apotheconpharma.com",
    },
    {
      shortName: "Adl Documentation",
      email: "adl.documentation@apotheconpharma.com",
    },
    {
      shortName: "Adl Formulation",
      email: "adl.formulation@apotheconpharma.com",
    },
    { shortName: "Adlhyd Lab1", email: "adlhyd.lab1@apotheconpharma.com" },
    { shortName: "Ajay Patel", email: "ajay.patel@apotheconpharma.com" },
    {
      shortName: "Amar Shippukar",
      email: "Amar.Shippukar@apotheconpharma.com",
    },
    { shortName: "Amit Bhagat", email: "amit.bhagat@apotheconpharma.com" },
    { shortName: "Analytica Qa", email: "analytica.qa@heconpharma.com" },
    { shortName: "Anil Dodiya", email: "anil.dodiya@apotheconpharma.com" },
    { shortName: "Anil Patel", email: "anil.patel@apotheconpharma.com" },
    {
      shortName: "Aniruddh Chauhan",
      email: "aniruddh.chauhan@apotheconpharma.com",
    },
    {
      shortName: "Anjali Choudhary",
      email: "anjali.choudhary@apotheconpharma.com",
    },
    { shortName: "Ankit Patel", email: "ankit.patel@apotheconpharma.com" },
    { shortName: "Ankit Vyas", email: "ankit.vyas@apotheconpharma.com" },
    { shortName: "Anshu Shahi", email: "anshu.shahi@apotheconpharma.com" },
    {
      shortName: "Anup Khambalikar",
      email: "anup.khambalikar@apotheconpharma.com",
    },
    { shortName: "Anurag Patel", email: "anurag.patel@apotheconpharma.com" },
    {
      shortName: "Apotheconenquiry",
      email: "ApotheconEnquiry@apotheconpharma.com",
    },
    { shortName: "Sag", email: "sag@apotheconpharma.com" },
    { shortName: "Arun Somani", email: "arun.somani@apotheconpharma.com" },
    { shortName: "Ashish Parikh", email: "Ashish.Parikh@apotheconpharma.com" },
    {
      shortName: "Bhaumik Thakar",
      email: "bhaumik.thakar@apotheconpharma.com",
    },
    {
      shortName: "Bhavesha Patel",
      email: "BhaveshA.Patel@apotheconpharma.com",
    },
    { shortName: "Bhavik Amin", email: "bhavik.amin@apotheconpharma.com" },
    { shortName: "Bhavik Patel", email: "bhavik.patel@apotheconpharma.com" },
    { shortName: "Bhavin Ankola", email: "bhavin.ankola@apotheconpharma.com" },
    { shortName: "Bhavin Rajput", email: "bhavin.rajput@apotheconpharma.com" },
    {
      shortName: "Bhumish Pandya",
      email: "bhumish.pandya@apotheconpharma.com",
    },
    { shortName: "Bhupesh Patel", email: "bhupesh.patel@apotheconpharma.com" },
    { shortName: "Cc Qa", email: "cc.qa@apotheconpharma.com" },
    {
      shortName: "Chandrakant Patil",
      email: "chandrakant.patil@apotheconpharma.com",
    },
    {
      shortName: "Chandrapalsinh Raulji",
      email: "chandrapalsinh.raulji@apotheconpharma.com",
    },
    {
      shortName: "Chandrashekhar Mehar",
      email: "chandrashekhar.mehar@apotheconpharma.com",
    },
    { shortName: "Chirag Bhatt", email: "Chirag.Bhatt@apotheconpharma.com" },
    { shortName: "Chirag Shah1", email: "Chirag.Shah1@apotheconpharma.com" },
    { shortName: "Chirag Shah", email: "Chirag.Shah@apotheconpharma.com" },
    {
      shortName: "Chiragkumar Baman",
      email: "chiragkumar.baman@apotheconpharma.com",
    },
    {
      shortName: "Conferenceadmin",
      email: "conferenceadmin@apotheconpharma.com",
    },
    { shortName: "Costing", email: "Costing@apotheconpharma.com" },
    {
      shortName: "Dharmendra Patel",
      email: "dharmendra.patel@apotheconpharma.com",
    },
    { shortName: "Dhaval Bhatt", email: "Dhaval.Bhatt@apotheconpharma.com" },
    {
      shortName: "Dhavalkumar Patel",
      email: "dhavalkumar.patel@apotheconpharma.com",
    },
    {
      shortName: "Dhruwal Shethwala",
      email: "dhruwal.shethwala@apotheconpharma.com",
    },
    { shortName: "Dilip Parmar", email: "Dilip.Parmar@apotheconpharma.com" },
    {
      shortName: "Dilipsinh Ataliya",
      email: "dilipsinh.ataliya@apotheconpharma.com",
    },
    { shortName: "Dipak Patil", email: "dipak.patil@apotheconpharma.com" },
    {
      shortName: "Divya Ghodasara",
      email: "divya.ghodasara@apotheconpharma.com",
    },
    { shortName: "Divyang Bhatt", email: "divyang.bhatt@apotheconpharma.com" },
    {
      shortName: "Divyesh Hansoti",
      email: "divyesh.hansoti@apotheconpharma.com",
    },
    {
      shortName: "Divyesh Raiyani",
      email: "divyesh.raiyani@apotheconpharma.com",
    },
    { shortName: "Amit Dodiya", email: "amit.dodiya@apotheconpharma.com" },
    { shortName: "Ehs", email: "EHS@apotheconpharma.com" },
    { shortName: "Ekta P", email: "ekta.p@apotheconpharma.com" },
    { shortName: "Eng", email: "eng@apotheconpharma.com" },
    { shortName: "Engineering", email: "Engineering@apotheconpharma.com" },
    { shortName: "Finance Dept2", email: "finance.dept2@apotheconpharma.com" },
    { shortName: "Accounts", email: "Accounts@apotheconpharma.com" },
    { shortName: "Formulation", email: "Formulation@apotheconpharma.com" },
    {
      shortName: "Formulation Prod",
      email: "Formulation.Prod@apotheconpharma.com",
    },
    { shortName: "Formulation1", email: "Formulation1@apotheconpharma.com" },
    {
      shortName: "Gunjan Jariwala",
      email: "gunjan.jariwala@apotheconpharma.com",
    },
    { shortName: "Hardik Patel", email: "hardik.patel@apotheconpharma.com" },
    { shortName: "Hardik Shah", email: "hardik.shah@apotheconpharma.com" },
    {
      shortName: "Harikrishna Patel",
      email: "harikrishna.patel@apotheconpharma.com",
    },
    {
      shortName: "Harshad Solanki",
      email: "harshad.solanki@apotheconpharma.com",
    },
    {
      shortName: "Harshadkumar Parmar",
      email: "harshadkumar.parmar@apotheconpharma.com",
    },
    { shortName: "Helpdesk It", email: "helpdesk.it@apotheconpharma.com" },
    { shortName: "Hemant Mande", email: "hemant.mande@apotheconpharma.com" },
    {
      shortName: "Himanshu Pandya",
      email: "himanshu.pandya@apotheconpharma.com",
    },
    {
      shortName: "Hitesh Shiroya",
      email: "hitesh.shiroya@apotheconpharma.com",
    },
    { shortName: "Hr Dept", email: "HR.Dept@apotheconpharma.com" },
    { shortName: "Hrd", email: "HRD@apotheconpharma.com" },
    { shortName: "Impurity Lab", email: "impurity.lab@apotheconpharma.com" },
    { shortName: "Ins User", email: "ins.user@apotheconpharma.com" },
    { shortName: "Instest", email: "instest@apotheconpharma.com" },
    { shortName: "Invitro Lab", email: "invitro.lab@apotheconpharma.com" },
    {
      shortName: "Ipqa Formulation",
      email: "IPQA.formulation@apotheconpharma.com",
    },
    { shortName: "Ipr Dept2", email: "ipr.dept2@apotheconpharma.com" },
    { shortName: "Ipr Dept3", email: "ipr.dept3@apotheconpharma.com" },
    { shortName: "Ipr Dept4", email: "ipr.dept4@apotheconpharma.com" },
    { shortName: "Ipr Dept1", email: "IPR.DEPT1@apotheconpharma.com" },
    { shortName: "Ishan Parmar", email: "ishan.parmar@apotheconpharma.com" },
    { shortName: "It", email: "IT@apotheconpharma.com" },
    {
      shortName: "Jagdish Solanki",
      email: "Jagdish.Solanki@apotheconpharma.com",
    },
    {
      shortName: "Jaishal Diwavala",
      email: "jaishal.diwavala@apotheconpharma.com",
    },
    { shortName: "Jaivik Shah", email: "jaivik.shah@apotheconpharma.com" },
    { shortName: "Jatin Patel", email: "jatin.patel@apotheconpharma.com" },
    {
      shortName: "Jatin Prajapati",
      email: "jatin.prajapati@apotheconpharma.com",
    },
    {
      shortName: "Jaydeep Savaliya",
      email: "jaydeep.savaliya@apotheconpharma.com",
    },
    {
      shortName: "Lvapi Material",
      email: "Lvapi.material@apotheconpharma.com",
    },
    {
      shortName: "Jayendra Gohil",
      email: "Jayendra.Gohil@apotheconpharma.com",
    },
    {
      shortName: "Jayesh Bhanderi",
      email: "jayesh.bhanderi@apotheconpharma.com",
    },
    { shortName: "Jayesh Joshi", email: "jayesh.joshi@apotheconpharma.com" },
    { shortName: "Jeyakumar1", email: "Jeyakumar1@apotheconpharma.com" },
    { shortName: "Jigar Shah", email: "jigar.shah@apotheconpharma.com" },
    {
      shortName: "Jignesh Chauhan",
      email: "jignesh.chauhan@apotheconpharma.com",
    },
    { shortName: "Jignesh Patel", email: "jignesh.patel@apotheconpharma.com" },
    {
      shortName: "Jitendra Devadhara",
      email: "jitendra.devadhara@apotheconpharma.com",
    },
    { shortName: "Jugal Mehta", email: "jugal.mehta@apotheconpharma.com" },
    { shortName: "Jyotir Patel", email: "jyotir.patel@apotheconpharma.com" },
    { shortName: "Kalpesh Patel", email: "kalpesh.patel@apotheconpharma.com" },
    { shortName: "Kamlesh Gohil", email: "kamlesh.gohil@apotheconpharma.com" },
    { shortName: "Kapil Soni", email: "kapil.soni@apotheconpharma.com" },
    { shortName: "Kartik Pandya", email: "kartik.pandya@apotheconpharma.com" },
    { shortName: "Ketan Parikh", email: "Ketan.Parikh@apotheconpharma.com" },
    { shortName: "Ketan Patel", email: "ketan.patel@apotheconpharma.com" },
    { shortName: "Ketan Suthar", email: "Ketan.Suthar@apotheconpharma.com" },
    {
      shortName: "Ketulkumar Patel",
      email: "ketulkumar.patel@apotheconpharma.com",
    },
    { shortName: "Keyur Pandya", email: "Keyur.Pandya@apotheconpharma.com" },
    { shortName: "Keyur Patel", email: "Keyur.Patel@apotheconpharma.com" },
    {
      shortName: "Keyursarvaiya_Cnkindia Com#Ext#",
      email: "keyursarvaiya_cnkindia.com#EXT#@apotheconpharma.com",
    },
    { shortName: "Keyur Shah", email: "keyur.shah@apotheconpharma.com" },
    { shortName: "Kiran Patel", email: "Kiran.Patel@apotheconpharma.com" },
    {
      shortName: "Kirtipalsinh Solanki",
      email: "kirtipalsinh.solanki@apotheconpharma.com",
    },
    {
      shortName: "Krishna Trivedi",
      email: "krishna.trivedi@apotheconpharma.com",
    },
    { shortName: "Krunal Patel", email: "Krunal.Patel@apotheconpharma.com" },
    { shortName: "Krunali Mali", email: "krunali.mali@apotheconpharma.com" },
    {
      shortName: "Lalajibhai Rathod",
      email: "lalajibhai.rathod@apotheconpharma.com",
    },
    { shortName: "Lalji Amipara", email: "lalji.amipara@apotheconpharma.com" },
    { shortName: "Sanjay Shah", email: "sanjay.shah@apotheconpharma.com" },
    { shortName: "Lvapi", email: "lvapi@apotheconpharma.com" },
    { shortName: "Engg Lvapi", email: "engg.lvapi@apotheconpharma.com" },
    { shortName: "Lvapi5", email: "lvapi5@apotheconpharma.com" },
    { shortName: "Lyolab", email: "lyolab@apotheconpharma.com" },
    { shortName: "Mahesh Lohar", email: "mahesh.lohar@apotheconpharma.com" },
    { shortName: "Manish Patel", email: "Manish.Patel@apotheconpharma.com" },
    {
      shortName: "Manisha Chauhan",
      email: "Manisha.Chauhan@apotheconpharma.com",
    },
    { shortName: "Manoj Pandey", email: "manoj.pandey@apotheconpharma.com" },
    { shortName: "Manoj Patra", email: "manoj.patra@apotheconpharma.com" },
    { shortName: "Manoj Sagaria", email: "manoj.sagaria@apotheconpharma.com" },
    {
      shortName: "Margi Shah_Waymade Co Uk#Ext#",
      email: "margi.shah_Waymade.co.uk#EXT#@apotheconpharma.com",
    },
    { shortName: "Mayank Shah", email: "Mayank.shah@apotheconpharma.com" },
    { shortName: "Mehul Shah", email: "Mehul.Shah@apotheconpharma.com" },
    { shortName: "Milan Patel", email: "milan.patel@apotheconpharma.com" },
    {
      shortName: "Milankumar Jasani",
      email: "milankumar.jasani@apotheconpharma.com",
    },
    {
      shortName: "Mishkaat Faizi",
      email: "mishkaat.faizi@apotheconpharma.com",
    },
    {
      shortName: "Mitesh Goswami",
      email: "mitesh.goswami@apotheconpharma.com",
    },
    { shortName: "Msaad", email: "msaad@apotheconpharma.com" },
    { shortName: "Mukesh Jadav", email: "mukesh.jadav@apotheconpharma.com" },
    { shortName: "Mukesh Patel", email: "Mukesh.Patel@apotheconpharma.com" },
    {
      shortName: "Mukesh Suvagia",
      email: "mukesh.suvagia@apotheconpharma.com",
    },
    {
      shortName: "Mukund Purohit",
      email: "Mukund.Purohit@apotheconpharma.com",
    },
    {
      shortName: "Najimmiya Shekh",
      email: "najimmiya.shekh@apotheconpharma.com",
    },
    {
      shortName: "Natasha Dsouza",
      email: "Natasha.Dsouza@apotheconpharma.com",
    },
    { shortName: "Nayan Patel", email: "nayan.patel@apotheconpharma.com" },
    { shortName: "Neeresh Dave", email: "Neeresh.Dave@apotheconpharma.com" },
    { shortName: "Nikeeta Joshi", email: "nikeeta.joshi@apotheconpharma.com" },
    {
      shortName: "Nikunjkumar Doshi",
      email: "nikunjkumar.doshi@apotheconpharma.com",
    },
    { shortName: "Nilesh Parmar", email: "nilesh.parmar@apotheconpharma.com" },
    { shortName: "Nimesh Patel", email: "nimesh.patel@apotheconpharma.com" },
    { shortName: "Nirav Vyas", email: "nirav.vyas@apotheconpharma.com" },
    {
      shortName: "Nirmal Parikh1",
      email: "nirmal.parikh1@apotheconpharma.com",
    },
    { shortName: "Nirmal Rawal", email: "nirmal.rawal@apotheconpharma.com" },
    { shortName: "Nirmal Parikh", email: "Nirmal.Parikh@apotheconpharma.com" },
    { shortName: "Niyaz Mansuri", email: "niyaz.mansuri@apotheconpharma.com" },
    { shortName: "Noreply_Sap", email: "noreply_sap@apotheconpharma.com" },
    { shortName: "O365 Admin", email: "o365.admin@apotheconpharma.com" },
    {
      shortName: "Sync_Adc_Db014Db17684",
      email: "Sync_ADC_db014db17684@apotheconpharma.com",
    },
    {
      shortName: "Padma Deshpande",
      email: "padma.deshpande@apotheconpharma.com",
    },
    {
      shortName: "Palkesh Krishnani",
      email: "palkesh.krishnani@apotheconpharma.com",
    },
    { shortName: "Pankaj Parmar", email: "Pankaj.Parmar@apotheconpharma.com" },
    { shortName: "Pankil Patel", email: "pankil.patel@apotheconpharma.com" },
    { shortName: "Parimal Patel", email: "parimal.patel@apotheconpharma.com" },
    { shortName: "Parle Global", email: "parle.global@apotheconpharma.com" },
    { shortName: "Parth Matalia", email: "parth.matalia@apotheconpharma.com" },
    { shortName: "Parth Sheth", email: "parth.sheth@apotheconpharma.com" },
    {
      shortName: "Pavan Kumarreddy",
      email: "pavan.kumarreddy@apotheconpharma.com",
    },
    { shortName: "Payable", email: "Payable@apotheconpharma.com" },
    { shortName: "Peptide Lab", email: "peptide.lab@apotheconpharma.com" },
    { shortName: "Piyush Patel", email: "piyush.patel@apotheconpharma.com" },
    {
      shortName: "Piyushkumar Patel",
      email: "piyushkumar.patel@apotheconpharma.com",
    },
    {
      shortName: "Pooja Hansaliya",
      email: "pooja.hansaliya@apotheconpharma.com",
    },
    { shortName: "Pradip Sheth", email: "Pradip.Sheth@apotheconpharma.com" },
    { shortName: "Pragnesh Vyas", email: "Pragnesh.Vyas@apotheconpharma.com" },
    { shortName: "Pranav Shah", email: "Pranav.Shah@apotheconpharma.com" },
    { shortName: "Pratik Patel", email: "Pratik.Patel@apotheconpharma.com" },
    {
      shortName: "Pratikkumar Patel",
      email: "pratikkumar.patel@apotheconpharma.com",
    },
    { shortName: "Pratip Patel", email: "pratip.patel@apotheconpharma.com" },
    {
      shortName: "Pratish Dadhaniya",
      email: "Pratish.Dadhaniya@apotheconpharma.com",
    },
    { shortName: "Printer", email: "printer@apotheconpharma.com" },
    { shortName: "Pritesh Patel", email: "pritesh.patel@apotheconpharma.com" },
    {
      shortName: "Priyanka Chaturvedi",
      email: "priyanka.chaturvedi@apotheconpharma.com",
    },
    {
      shortName: "Priyanshi Soni",
      email: "priyanshi.soni@apotheconpharma.com",
    },
    { shortName: "Production1", email: "Production1@apotheconpharma.com" },
    { shortName: "Purchase", email: "purchase@apotheconpharma.com" },
    { shortName: "Qa Compliance", email: "qa.compliance@apotheconpharma.com" },
    { shortName: "Qa Dept", email: "QA.Dept@apotheconpharma.com" },
    {
      shortName: "Qa Formulation",
      email: "QA.formulation@apotheconpharma.com",
    },
    { shortName: "Qa Validation", email: "qa.validation@apotheconpharma.com" },
    { shortName: "Qa Issuance", email: "QA.ISSUANCE@apotheconpharma.com" },
    {
      shortName: "Qc Documentation",
      email: "qc.documentation@apotheconpharma.com",
    },
    { shortName: "Qc Lab1", email: "Qc.Lab1@apotheconpharma.com" },
    { shortName: "Qc Lab2", email: "QC.Lab2@apotheconpharma.com" },
    { shortName: "Qc Lab3", email: "Qc.Lab3@apotheconpharma.com" },
    { shortName: "Qc Micro", email: "QC.Micro@apotheconpharma.com" },
    { shortName: "Ra Dept", email: "Ra.Dept@apotheconpharma.com" },
    { shortName: "Raghav Sharma", email: "raghav.sharma@apotheconpharma.com" },
    { shortName: "Rahul Verma", email: "rahul.verma@apotheconpharma.com" },
    { shortName: "Jeyakumar", email: "Jeyakumar@apotheconpharma.com" },
    {
      shortName: "Rajendra Prasad",
      email: "rajendra.prasad@apotheconpharma.com",
    },
    {
      shortName: "Rajendrasinh Rathod",
      email: "rajendrasinh.rathod@apotheconpharma.com",
    },
    { shortName: "Rajesh Patel", email: "Rajesh.Patel@apotheconpharma.com" },
    { shortName: "Rajesh Thekdi", email: "Rajesh.Thekdi@apotheconpharma.com" },
    {
      shortName: "Rakeshkumar Yadav",
      email: "rakeshkumar.yadav@apotheconpharma.com",
    },
    {
      shortName: "Rambhai Thapaliya",
      email: "rambhai.thapaliya@apotheconpharma.com",
    },
    {
      shortName: "Ramchandra Prajapati",
      email: "ramchandra.prajapati@apotheconpharma.com",
    },
    { shortName: "Ramesh Kumar", email: "ramesh.kumar@apotheconpharma.com" },
    { shortName: "Rd Lab3", email: "rd.lab3@apotheconpharma.com" },
    { shortName: "Rda Lab1", email: "RDA.Lab1@apotheconpharma.com" },
    { shortName: "Rda Lab2", email: "RDA.Lab2@apotheconpharma.com" },
    { shortName: "Rda Lab3", email: "RDA.Lab3@apotheconpharma.com" },
    { shortName: "Rda Lab4", email: "RDA.Lab4@apotheconpharma.com" },
    { shortName: "Rda Lab5", email: "RDA.Lab5@apotheconpharma.com" },
    { shortName: "Rdt", email: "RDT@apotheconpharma.com" },
    { shortName: "Reception", email: "reception@apotheconpharma.com" },
    {
      shortName: "Regulatory Affairs",
      email: "Regulatory.Affairs@apotheconpharma.com",
    },
    { shortName: "Rnd Common", email: "RND.COMMON@apotheconpharma.com" },
    { shortName: "Rnd Doc", email: "RND.Doc@apotheconpharma.com" },
    { shortName: "Rnd Document1", email: "RND.Document1@apotheconpharma.com" },
    { shortName: "Rnd Document2", email: "RND.Document2@apotheconpharma.com" },
    { shortName: "Rnd Lab1", email: "RND.Lab1@apotheconpharma.com" },
    { shortName: "Rnd Lab2", email: "RND.Lab2@apotheconpharma.com" },
    { shortName: "Rnd Lab3", email: "RND.Lab3@apotheconpharma.com" },
    { shortName: "Rnd Lab4", email: "RND.Lab4@apotheconpharma.com" },
    { shortName: "Rnd Lab5", email: "RND.Lab5@apotheconpharma.com" },
    { shortName: "Rnd Lab6", email: "RND.Lab6@apotheconpharma.com" },
    { shortName: "Rnd Lab7", email: "RND.Lab7@apotheconpharma.com" },
    { shortName: "Rndhyd Lab1", email: "rndhyd.lab1@apotheconpharma.com" },
    { shortName: "Rndhyd Lab2", email: "rndhyd.lab2@apotheconpharma.com" },
    { shortName: "Rndhyd Lab3", email: "rndhyd.lab3@apotheconpharma.com" },
    { shortName: "Ronak Mehta", email: "ronak.mehta@apotheconpharma.com" },
    { shortName: "Ronak Shah", email: "ronak.shah@apotheconpharma.com" },
    { shortName: "Ronak Thaker", email: "Ronak.Thaker@apotheconpharma.com" },
    {
      shortName: "Ruchit Upadhyay",
      email: "ruchit.upadhyay@apotheconpharma.com",
    },
    { shortName: "Sachin Patel", email: "sachin.patel@apotheconpharma.com" },
    {
      shortName: "Sachin Prajapati",
      email: "sachin.prajapati@apotheconpharma.com",
    },
    { shortName: "Sagar Kaneria", email: "sagar.kaneria@apotheconpharma.com" },
    {
      shortName: "Sagarkumar Talpada",
      email: "sagarkumar.talpada@apotheconpharma.com",
    },
    { shortName: "Sahaj Thakkar", email: "Sahaj.Thakkar@apotheconpharma.com" },
    {
      shortName: "Sandipkumar Sarvaiya",
      email: "sandipkumar.sarvaiya@apotheconpharma.com",
    },
    { shortName: "Sanjiv Tomer", email: "sanjiv.tomer@apotheconpharma.com" },
    { shortName: "Sanket Patel", email: "sanket.patel@apotheconpharma.com" },
    { shortName: "Santosh Vakil", email: "Santosh.Vakil@apotheconpharma.com" },
    { shortName: "Saurabh Mehta", email: "saurabh.mehta@apotheconpharma.com" },
    { shortName: "Security", email: "Security@apotheconpharma.com" },
    {
      shortName: "Shahil Makwana",
      email: "shahil.makwana@apotheconpharma.com",
    },
    {
      shortName: "Shailesh Vaghasia",
      email: "Shailesh.Vaghasia@apotheconpharma.com",
    },
    { shortName: "Soni Yatin", email: "Soni.Yatin@apotheconpharma.com" },
    { shortName: "Spd Dwivedi", email: "spd.dwivedi@apotheconpharma.com" },
    {
      shortName: "Srijith Kutala",
      email: "srijith.kutala@apotheconpharma.com",
    },
    { shortName: "Stores", email: "Stores@apotheconpharma.com" },
    { shortName: "Stores2793", email: "Stores2793@apotheconpharma.com" },
    { shortName: "Subbu Porala", email: "subbu.porala@apotheconpharma.com" },
    { shortName: "Sudhir Shah", email: "sudhir.shah@apotheconpharma.com" },
    {
      shortName: "Sunildatt Parmar",
      email: "sunildatt.parmar@apotheconpharma.com",
    },
    {
      shortName: "Sunilkumar Patel",
      email: "sunilkumar.patel@apotheconpharma.com",
    },
    { shortName: "Surbhi Rana", email: "surbhi.rana@apotheconpharma.com" },
    {
      shortName: "Suresh Chhuchhar",
      email: "suresh.chhuchhar@apotheconpharma.com",
    },
    {
      shortName: "Suyog Kavalkar",
      email: "suyog.kavalkar@apotheconpharma.com",
    },
    { shortName: "Svapi1", email: "SVAPI1@apotheconpharma.com" },
    { shortName: "Svapi2", email: "SVAPI2@apotheconpharma.com" },
    { shortName: "Svapi3", email: "svapi3@apotheconpharma.com" },
    { shortName: "Tally Srv", email: "Tally.Srv@apotheconpharma.com" },
    {
      shortName: "Technology Transfer",
      email: "Technology.Transfer@apotheconpharma.com",
    },
    { shortName: "Tejas Panchal", email: "tejas.panchal@apotheconpharma.com" },
    { shortName: "Tejas Patel", email: "tejas.patel@apotheconpharma.com" },
    {
      shortName: "Tejash Thakkar",
      email: "Tejash.Thakkar@apotheconpharma.com",
    },
    { shortName: "Test", email: "test@apotheconpharma.com" },
    { shortName: "Tirath Jadav", email: "tirath.jadav@apotheconpharma.com" },
    {
      shortName: "Trupans Gandhi",
      email: "trupans.gandhi@apotheconpharma.com",
    },
    { shortName: "Tushar Parekh", email: "Tushar.Parekh@apotheconpharma.com" },
    {
      shortName: "Vaibhav Harsola",
      email: "vaibhav.harsola@apotheconpharma.com",
    },
    { shortName: "Validationapi", email: "validationapi@apotheconpharma.com" },
    {
      shortName: "Vendor Dispatchqa",
      email: "vendor.dispatchqa@apotheconpharma.com",
    },
    { shortName: "Vijay Sharma", email: "vijay.sharma@apotheconpharma.com" },
    { shortName: "Vinay Talmale", email: "vinay.talmale@apotheconpharma.com" },
    { shortName: "Vipul Gajjar", email: "vipul.gajjar@apotheconpharma.com" },
    {
      shortName: "Vishalkumar Patel",
      email: "vishalkumar.patel@apotheconpharma.com",
    },
    { shortName: "Zalak Mevada", email: "zalak.mevada@apotheconpharma.com" },
  ];

  const [recurrenceType, setRecurrenceType] = useState("none");
  const [recurrenceEndDate, setRecurrenceEndDate] = useState("");
  const [recurrenceDay, setRecurrenceDay] = useState("monday");
  const [recurrenceCount, setRecurrenceCount] = useState(1);
  const [recurrenceDayOfWeek, setRecurrenceDayOfWeek] = useState(1); // 0 (Sunday) to 6 (Saturday)

  const fetchBookings = async () => {
    try {
      const response = await axios.get(
        "https://01-30225:1010/api/booking"
      );
      setExistingBookings(response.data);
    } catch (err) {
      setError("Error fetching bookings");
      resetForm();
    }
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  const isTimeSlotBooked = useCallback(
    (start, end) => {
      return existingBookings.some((booking) => {
        const activeStatuses = ["approved", "ongoing"];
        if (
          booking.room === room &&
          booking.date === date &&
          activeStatuses.includes(booking.status)
        ) {
          return (
            (start >= booking.startTime && start < booking.endTime) ||
            (end > booking.startTime && end <= booking.endTime) ||
            (start < booking.startTime && end > booking.endTime)
          );
        }
        return false;
      });
    },
    [existingBookings, room, date]
  );

  const validateTime = () => {
    const now = new Date();
    const todayDate = now.toISOString().split("T")[0];

    // Check if start and end times are filled
    if (!startTime || !endTime) {
      setError("Start time and end time are required.");
      return false;
    }

    // Convert times to Date objects for comparison
    const start = new Date(`${date}T${startTime}`);
    const end = new Date(`${date}T${endTime}`);

    if (start.getTime() === end.getTime()) {
      setError("Start time cannot be equal to end time.");
      return false;
    }

    if (start.getTime() > end.getTime()) {
      setError("End time must be after start time.");
      return false;
    }

    if (date < todayDate) {
      setError("You cannot select a date in the past.");
      return false;
    }

    if (date === todayDate && start < now) {
      setError("You cannot book a time slot in the past.");
      return false;
    }

    setError("");
    return true;
  };

  useEffect(() => {
    if (date && startTime && endTime && room) {
      const start = startTime;
      const end = endTime;

      if (isTimeSlotBooked(start, end)) {
        setBookingConflict("This time slot is already booked.");
        alert("This time slot is already booked.");
      } else {
        setBookingConflict("");
      }
    }
  }, [date, startTime, endTime, room, existingBookings, isTimeSlotBooked]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (
      !empName ||
      !employeeId ||
      !date ||
      !startTime ||
      !endTime ||
      !email ||
      !room ||
      !ma ||
      !bookedBy ||
      !meetingType
    ) {
      setError("All fields are required!");
      return;
    }

    if (!validateTime()) return;

    if (bookingConflict) {
      setError(bookingConflict);
      return;
    }

    try {
      await axios.post("https://01-30225:1010/api/booking", {
        empName,
        employeeId,
        date,
        startTime,
        endTime,
        email,
        room,
        cc: Array.isArray(cc) ? cc.join(", ") : cc,
        ma,
        bookedBy,
        meetingType,
        recurrenceType, // daily / weekly / monthly / none
        recurrenceEndDate, // optional
        recurrenceCount, // optional
        recurrenceDayOfWeek, // for weekly
      });
      alert(
        "Your Booking Request is Submitted Successfully! We will update you about the meeting through Email."
      );
      // Reload form after successful submission
      resetForm();
    } catch (err) {
      setError("Error submitting booking request");
      // Reload form if there's an error
      resetForm();
    }
  };

  const getLoggedInUser = () => {
    const token = sessionStorage.getItem("token");
    if (token) return jwtDecode(token);
    return null;
  };

  useEffect(() => {
    const loggedInUser = getLoggedInUser();
    if (loggedInUser) {
      setBookedBy(loggedInUser.employeeId);
    }
  }, []);

  const resetForm = () => {
    setDate("");
    setStartTime("");
    setEndTime("");
    setRoom("");
    setError("");
    setBookingConflict("");
    setEmail("");
    setEmpName("");
    setEmployeeId("");
    setMa("");
    setCc([]);
    setMeetingType("");
  };

  // Fetch all employees once on component mount
  useEffect(() => {
    const fetchAllEmployees = async () => {
      try {
        const res = await axios.get(
          "https://01-30225:1010/api/employees",
          {
            headers: {
              Authorization: `Bearer ${sessionStorage.getItem("token")}`,
            },
          }
        );
        setAllEmployees(res.data);
      } catch (err) {
        console.error("Failed to fetch employees:", err);
      }
    };
    fetchAllEmployees();
  }, []);

  // Fetch employee name when employeeId changes and is valid
  useEffect(() => {
    if (employeeId && /^AP\d{4}$/.test(employeeId)) {
      const employee = allEmployees.find(
        (emp) => emp.employeeId === employeeId
      );
      if (employee) {
        setEmpName(employee.name);
        setNameFetchError("");
      } else {
        setEmpName("");
        setNameFetchError("Employee not found");
      }
    } else {
      setEmpName("");
      setNameFetchError("");
    }
  }, [employeeId, allEmployees]);

  // Clear 'All fields are required!' error when all fields are filled
  useEffect(() => {
    if (
      empName &&
      employeeId &&
      date &&
      startTime &&
      endTime &&
      email &&
      room &&
      ma &&
      bookedBy &&
      meetingType &&
      error === "All fields are required!"
    ) {
      setError("");
    }
  }, [
    empName,
    employeeId,
    date,
    startTime,
    endTime,
    email,
    room,
    ma,
    bookedBy,
    meetingType,
    error,
  ]);

  return (
    <Box sx={{ flexGrow: 1, p: 3, zIndex: 1 }} overflow={"visible"}>
      <Grid container spacing={2}>
        {/* Booking Form */}
        <Grid item xs={12} md={7}>
          <Paper elevation={3} sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>
              Booking Form
            </Typography>
            <form onSubmit={handleSubmit}>
              {/* STEP 1: Date and Room */}
              <TextField
                type="date"
                label="Select Date"
                value={date}
                disabled={showDetailsStep}
                onChange={(e) => {
                  setDate(e.target.value);
                  setShowDetailsStep(false);
                }}
                InputProps={{
                  inputProps: {
                    min: new Date().toISOString().split("T")[0], // disables past dates
                  },
                }}
                InputLabelProps={{ shrink: true }}
                fullWidth
                margin="normal"
              />

              <TextField
                label="Select Room"
                value={room}
                onClick={() => {
                  if (!showDetailsStep) setRoomModalOpen(true);
                }}
                fullWidth
                margin="normal"
                disabled={showDetailsStep}
                InputProps={{
                  readOnly: true,
                }}
                placeholder="Click to select a room"
                sx={{
                  cursor: showDetailsStep ? "not-allowed" : "pointer",
                  backgroundColor: showDetailsStep ? "#f5f5f5" : "inherit",
                }}
              />
              {room && !showDetailsStep && (
                <Box mt={1}>
                  <Button
                    variant="outlined"
                    color="secondary"
                    onClick={() => setRoom("")}
                  >
                    Clear Room Selection
                  </Button>
                </Box>
              )}
              {/* STEP 2: Time selection only when date and room are selected */}
              {date && room && (
                <>
                  <Grid container spacing={2} mt={1}>
                    <Grid item xs={6}>
                      <TextField
                        fullWidth
                        disabled={showDetailsStep}
                        label="Start Time"
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                      />
                    </Grid>
                    <Grid item xs={6}>
                      <TextField
                        fullWidth
                        disabled={showDetailsStep}
                        label="End Time"
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                      />
                    </Grid>
                  </Grid>
                  <Grid container spacing={2} mt={2}>
                    <Grid item xs={12}>
                      <Paper
                        elevation={2}
                        sx={{
                          p: 2,
                          borderRadius: "14px",
                          backgroundColor: "rgba(255,255,255,0.85)",
                          backdropFilter: "blur(8px)",
                          transition: "all 0.3s ease",
                          "&:hover": { boxShadow: "0 0 15px rgba(0,0,0,0.08)" },
                        }}
                      >
                        <Typography
                          variant="subtitle1"
                          fontWeight={600}
                          color="primary"
                          gutterBottom
                        >
                          Recurrence Settings
                        </Typography>

                        <Grid container spacing={2} alignItems="center">
                          {/* Recurrence Type */}
                          <Grid item xs={12} sm={6}>
                            <TextField
                              select
                              fullWidth
                              label="Recurrence Type"
                              value={recurrenceType}
                              onChange={(e) =>
                                setRecurrenceType(e.target.value)
                              }
                              SelectProps={{ native: true }}
                            >
                              <option value="none">None</option>
                              <option value="daily">Daily</option>
                              <option value="weekly">Weekly</option>
                            </TextField>
                          </Grid>

                          {/* Weekly Day Picker (only visible if weekly) */}
                          {recurrenceType === "weekly" && (
                            <Grid item xs={12} sm={6}>
                              <TextField
                                select
                                fullWidth
                                label="Day of Week"
                                value={recurrenceDay}
                                onChange={(e) =>
                                  setRecurrenceDay(e.target.value)
                                }
                                SelectProps={{ native: true }}
                              >
                                <option value="monday">Monday</option>
                                <option value="tuesday">Tuesday</option>
                                <option value="wednesday">Wednesday</option>
                                <option value="thursday">Thursday</option>
                                <option value="friday">Friday</option>
                                <option value="saturday">Saturday</option>
                                <option value="sunday">Sunday</option>
                              </TextField>
                            </Grid>
                          )}

                          {/* End Date (only when recurrence is not none) */}
                          {recurrenceType !== "none" && (
                            <Grid item xs={12} sm={6}>
                              <TextField
                                fullWidth
                                type="date"
                                label="Recurrence End Date"
                                InputProps={{
                                  inputProps: {
                                    min:
                                      date ||
                                      new Date().toISOString().split("T")[0], // cannot be before selected date
                                  },
                                }}
                                InputLabelProps={{ shrink: true }}
                                value={recurrenceEndDate}
                                onChange={(e) => {
                                  const selectedEndDate = e.target.value;
                                  if (date && selectedEndDate < date) {
                                    setError(
                                      "Recurrence end date cannot be before the booking date."
                                    );
                                    setRecurrenceEndDate("");
                                  } else {
                                    setError("");
                                    setRecurrenceEndDate(selectedEndDate);
                                  }
                                }}
                              />
                            </Grid>
                          )}
                        </Grid>
                      </Paper>

                      {/* NEXT Button */}
                      {startTime && endTime && !showDetailsStep && (
                        <Box
                          mt={3}
                          display="flex"
                          flexDirection={{ xs: "column", sm: "row" }}
                          alignItems="center"
                          justifyContent="space-between"
                          gap={2}
                        >
                          <Button
                            variant="contained"
                            size="large"
                            onClick={() => {
                              if (validateTime()) setShowDetailsStep(true);
                            }}
                            disabled={!!bookingConflict}
                            sx={{
                              borderRadius: "10px",
                              px: 4,
                              py: 1.5,
                              fontWeight: 600,
                            }}
                          >
                            Next
                          </Button>

                          {bookingConflict && !showDetailsStep && (
                            <Button
                              variant="outlined"
                              color="error"
                              onClick={() => {
                                resetForm();
                                setShowDetailsStep(false);
                              }}
                              sx={{
                                borderRadius: "10px",
                                px: 4,
                                py: 1.5,
                                fontWeight: 500,
                              }}
                            >
                              Reset Form
                            </Button>
                          )}

                          {error && (
                            <Typography color="error" mt={2}>
                              {error}
                            </Typography>
                          )}
                        </Box>
                      )}
                    </Grid>
                  </Grid>
                </>
              )}

              {/* STEP 3: Show EMPLOYEE DETAILS only if Next clicked */}
              {showDetailsStep && (
                <>
                  <Grid container spacing={2} mt={1}>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        label="Employee ID"
                        value={employeeId}
                        onChange={handleChange}
                        margin="normal"
                        fullWidth
                        inputProps={{
                          maxLength: 6,
                          inputMode: "numeric",
                          pattern: "AP[0-9]{4}",
                        }}
                        helperText="Format: AP9999"
                      />
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        label="Employee Name"
                        value={empName}
                        margin="normal"
                        fullWidth
                        InputProps={{ readOnly: true }}
                      />
                    </Grid>
                  </Grid>
                  {nameFetchError && (
                    <Typography color="error">{nameFetchError}</Typography>
                  )}
                  <Typography mt={2}>Enter Your Email</Typography>
                  <CreatableSelect
                    menuPortalTarget={document.body}
                    styles={{
                      menuPortal: (base) => ({ ...base, zIndex: 1600 }),
                    }}
                    isMulti={false}
                    isClearable
                    options={emailList.map((item) => ({
                      value: item.email,
                      label: item.shortName,
                    }))}
                    value={email ? { value: email, label: email } : null}
                    onChange={(selected) => setEmail(selected?.value || "")}
                    onCreateOption={(inputValue) => setEmail(inputValue)}
                  />

                  <Typography mt={2}>Enter CC Emails</Typography>
                  <CreatableSelect
                    menuPortalTarget={document.body}
                    styles={{
                      menuPortal: (base) => ({ ...base, zIndex: 1600 }),
                    }}
                    isMulti
                    isClearable
                    options={emailList.map((item) => ({
                      value: item.email,
                      label: item.shortName,
                    }))}
                    value={cc.map((email) => ({ value: email, label: email }))}
                    onChange={(selectedOptions) =>
                      setCc(selectedOptions.map((option) => option.value))
                    }
                    onCreateOption={(inputValue) => setCc([...cc, inputValue])}
                  />
                  <TextField
                    fullWidth
                    margin="normal"
                    label="Meeting Type"
                    value={meetingType}
                    onChange={(e) => setMeetingType(e.target.value)}
                    select
                    SelectProps={{
                      native: true,
                    }}
                  >
                    <option value=""></option>
                    <option value="In-Person">In-Person</option>
                    <option value="Microsoft Teams">Microsoft Teams</option>
                  </TextField>
                  <TextField
                    fullWidth
                    margin="normal"
                    label="Meeting Agenda"
                    value={ma}
                    onChange={(e) => setMa(e.target.value)}
                    inputProps={{
                      minLength: 20,
                    }}
                  />

                  {error && <Typography color="error">{error}</Typography>}

                  {/* STEP 4: Submit and Reset */}
                  <Box mt={2} display="flex" justifyContent="space-between">
                    <Button
                      type="submit"
                      variant="contained"
                      disabled={!!bookingConflict || !!error}
                    >
                      Submit
                    </Button>
                    <Button
                      variant="outlined"
                      onClick={() => {
                        // Go back to previous step
                        setShowDetailsStep(false);
                      }}
                    >
                      Back
                    </Button>
                    {bookingConflict && !showDetailsStep && (
                      <Box mt={2}>
                        <Button
                          variant="outlined"
                          color="error"
                          onClick={() => {
                            resetForm();
                            setShowDetailsStep(false);
                          }}
                        >
                          Reset Form
                        </Button>
                      </Box>
                    )}
                  </Box>
                </>
              )}
            </form>
          </Paper>
        </Grid>
        <Dialog
          open={roomModalOpen}
          onClose={() => setRoomModalOpen(false)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>
            {showDetailsStep ? "Room Selection Locked" : "Select a Room"}
          </DialogTitle>
          <DialogContent>
            {showDetailsStep && (
              <Typography color="error" align="center" mb={2}>
                You cannot change the room after proceeding. Please reset the
                form to change it.
              </Typography>
            )}
            <Grid container spacing={2}>
              {roomOptions.map((roomOption) => (
                <Grid item xs={12} sm={6} md={4} key={roomOption.name}>
                  <Card sx={{ opacity: showDetailsStep ? 0.5 : 1 }}>
                    <CardActionArea
                      disabled={showDetailsStep}
                      onClick={() => {
                        if (!showDetailsStep) {
                          setRoom(roomOption.name);
                          setRoomModalOpen(false);
                        }
                      }}
                    >
                      <CardMedia
                        component="img"
                        height="160"
                        image={roomOption.image}
                        alt={roomOption.name}
                      />
                      <CardContent>
                        <Typography variant="h6" align="center">
                          {roomOption.name}
                        </Typography>
                        <Typography
                          variant="body2"
                          align="center"
                          color="textSecondary"
                        >
                          {existingBookings.filter(
                            (b) => b.room === roomOption.name && b.date === date
                          ).length > 0
                            ? `Booked for ${
                                existingBookings.filter(
                                  (b) =>
                                    b.room === roomOption.name &&
                                    b.date === date
                                ).length
                              } Meeting(s)`
                            : "Available"}
                        </Typography>
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Grid>
              ))}
            </Grid>
          </DialogContent>
        </Dialog>

        {/* Existing Bookings */}
        {room && (
          <Grid item xs={12} md={5}>
            <Paper elevation={2} sx={{ p: 3 }}>
              <Typography variant="h5" gutterBottom>
                Existing Bookings
              </Typography>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Start</TableCell>
                      <TableCell>End</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {existingBookings
                      .filter((b) => b.room === room && b.date === date)
                      .map((b) => (
                        <TableRow
                          key={b._id}
                          sx={{
                            backgroundColor:
                              b.status === "approved"
                                ? "#92fdab"
                                : b.status === "pending"
                                  ? "#ffdc72"
                                  : b.status === "declined" ||
                                      b.status === "cancelled"
                                    ? "#f57683"
                                    : b.status === "ongoing"
                                      ? "#8ac3ff"
                                      : b.status === "closed"
                                        ? "#e4e4e4"
                                        : b.status === "completed"
                                          ? "#f38aee"
                                          : "",
                          }}
                        >
                          <TableCell>{b.startTime}</TableCell>
                          <TableCell>{b.endTime}</TableCell>
                          <TableCell>{b.status}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          </Grid>
        )}
      </Grid>
    </Box>
  );
};

export default BookingForm;
