import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  DEFAULT_DOCUMENT_TEMPLATE_V1,
  DEFAULT_NUMBER_SERIES,
  DEFAULT_TC_PRESETS,
  KARM_COMPANY_PROFILE,
  REFERENCE_DOCUMENTS,
} from '@karm/shared';

const seed = {
  contacts: [
    { contact_id: 'c1', contact_name: 'Dilip Buildcon Ltd', contact_type: 'customer', outstanding: '64944.84', outstanding_formatted: '₹64,944.84', gstin: '23AAACD1234A1Z5', billing_address: 'Bhopal, Madhya Pradesh', contact_person: 'Rajesh Kumar', phone: '9876543210', email: 'rajesh@dilipbuildcon.com' },
    { contact_id: 'c2', contact_name: 'Apex Infra', contact_type: 'customer', outstanding: '18400.00', outstanding_formatted: '₹18,400.00', gstin: '23AABCA5678B2Z6', billing_address: 'Indore, Madhya Pradesh', contact_person: 'Suresh Patel', phone: '9876543211', email: 'suresh@apexinfra.com' },
    { contact_id: 'c3', contact_name: 'Narmada Projects', contact_type: 'customer', outstanding: '9080.00', outstanding_formatted: '₹9,080.00', gstin: '23AACCN9012C3Z7', billing_address: 'Jabalpur, Madhya Pradesh', contact_person: 'Mahesh Singh', phone: '9876543212', email: 'mahesh@narmadaprojects.com' },
    { contact_id: 'c4', contact_name: 'Vindhya Construction', contact_type: 'customer', outstanding: '125000.00', outstanding_formatted: '₹1,25,000.00', gstin: '23AADCV4321D4Z8', billing_address: 'Rewa, Madhya Pradesh', contact_person: 'Vikram Sharma', phone: '9876543213', email: 'vikram@vindhyaconstruction.com' },
    { contact_id: 'c5', contact_name: 'Satpura Builders', contact_type: 'customer', outstanding: '56700.50', outstanding_formatted: '₹56,700.50', gstin: '23AAECS5432E5Z9', billing_address: 'Hoshangabad, Madhya Pradesh', contact_person: 'Deepak Joshi', phone: '9876543214', email: 'deepak@satpurabuilders.com' },
    { contact_id: 'c6', contact_name: 'Mahakoshal Enterprises', contact_type: 'customer', outstanding: '234000.00', outstanding_formatted: '₹2,34,000.00', gstin: '23AAFEM6543F6Z0', billing_address: 'Sagar, Madhya Pradesh', contact_person: 'Ramesh Gupta', phone: '9876543215', email: 'ramesh@mahakoshal.com' },
    { contact_id: 'c7', contact_name: 'Bundelkhand Infra', contact_type: 'customer', outstanding: '89200.75', outstanding_formatted: '₹89,200.75', gstin: '23AAGBI7654G7Z1', billing_address: 'Chhatarpur, Madhya Pradesh', contact_person: 'Anil Verma', phone: '9876543216', email: 'anil@bundelkhandinfra.com' },
    { contact_id: 'c8', contact_name: 'Malwa Construction Co', contact_type: 'customer', outstanding: '156800.25', outstanding_formatted: '₹1,56,800.25', gstin: '23AAHCC8765H8Z2', billing_address: 'Ujjain, Madhya Pradesh', contact_person: 'Sunil Agarwal', phone: '9876543217', email: 'sunil@malwaconstruction.com' },
    { contact_id: 'c9', contact_name: 'Nimar Projects Ltd', contact_type: 'customer', outstanding: '45300.00', outstanding_formatted: '₹45,300.00', gstin: '23AAINP9876I9Z3', billing_address: 'Khandwa, Madhya Pradesh', contact_person: 'Manoj Tiwari', phone: '9876543218', email: 'manoj@nimarprojects.com' },
    { contact_id: 'c10', contact_name: 'Chambal Builders', contact_type: 'customer', outstanding: '201500.00', outstanding_formatted: '₹2,01,500.00', gstin: '23AAJCB0987J0Z4', billing_address: 'Morena, Madhya Pradesh', contact_person: 'Prakash Yadav', phone: '9876543219', email: 'prakash@chambalbuilders.com' },
    { contact_id: 'c11', contact_name: 'Maharashtra State Road Dev Corp', contact_type: 'customer', outstanding: '500000.00', outstanding_formatted: '₹5,00,000.00', gstin: '27AAKMS1234K1Z5', billing_address: 'Mumbai, Maharashtra', contact_person: 'Amit Deshmukh', phone: '9876543220', email: 'amit@msrdc.com' },
    { contact_id: 'c12', contact_name: 'Gujarat Urban Dev Company', contact_type: 'customer', outstanding: '750000.00', outstanding_formatted: '₹7,50,000.00', gstin: '24AALGU2345L2Z6', billing_address: 'Ahmedabad, Gujarat', contact_person: 'Rajesh Modi', phone: '9876543221', email: 'rajesh@gudc.com' },
    { contact_id: 'c13', contact_name: 'Rajasthan State Highway Auth', contact_type: 'customer', outstanding: '1200000.00', outstanding_formatted: '₹12,00,000.00', gstin: '08AAMRA3456M3Z7', billing_address: 'Jaipur, Rajasthan', contact_person: 'Sanjay Singh', phone: '9876543222', email: 'sanjay@rsha.com' },
    { contact_id: 'c14', contact_name: 'UP Expressways Industrial Dev', contact_type: 'customer', outstanding: '950000.00', outstanding_formatted: '₹9,50,000.00', gstin: '09AANUE4567N4Z8', billing_address: 'Lucknow, Uttar Pradesh', contact_person: 'Vivek Singh', phone: '9876543223', email: 'vivek@upeida.com' },
    { contact_id: 'c15', contact_name: 'Bihar Road Construction Dept', contact_type: 'customer', outstanding: '680000.00', outstanding_formatted: '₹6,80,000.00', gstin: '10AABRD5678O5Z9', billing_address: 'Patna, Bihar', contact_person: 'Rajiv Kumar', phone: '9876543224', email: 'rajiv@brd.gov.in' },
    { contact_id: 'c16', contact_name: 'Karnataka PWD', contact_type: 'customer', outstanding: '1100000.00', outstanding_formatted: '₹11,00,000.00', gstin: '29AACPW6789P6Z0', billing_address: 'Bangalore, Karnataka', contact_person: 'Ganesh Rao', phone: '9876543225', email: 'ganesh@karnatakapwd.gov.in' },
    { contact_id: 'c17', contact_name: 'Tamil Nadu Road Dev Corp', contact_type: 'customer', outstanding: '870000.00', outstanding_formatted: '₹8,70,000.00', gstin: '33AADTR7890Q7Z1', billing_address: 'Chennai, Tamil Nadu', contact_person: 'Karthik Rajan', phone: '9876543226', email: 'karthik@tnrdc.com' },
    { contact_id: 'c18', contact_name: 'Telangana R&B Dept', contact_type: 'customer', outstanding: '720000.00', outstanding_formatted: '₹7,20,000.00', gstin: '36AAETR8901R8Z2', billing_address: 'Hyderabad, Telangana', contact_person: 'Venkat Reddy', phone: '9876543227', email: 'venkat@trbd.gov.in' },
    { contact_id: 'c19', contact_name: 'West Bengal Highway Dept', contact_type: 'customer', outstanding: '540000.00', outstanding_formatted: '₹5,40,000.00', gstin: '19AAFWH9012S9Z3', billing_address: 'Kolkata, West Bengal', contact_person: 'Subrata Das', phone: '9876543228', email: 'subrata@wbhd.gov.in' },
    { contact_id: 'c20', contact_name: 'Odisha Works Dept', contact_type: 'customer', outstanding: '380000.00', outstanding_formatted: '₹3,80,000.00', gstin: '21AAGOW0123T0Z4', billing_address: 'Bhubaneswar, Odisha', contact_person: 'Prasad Mohanty', phone: '9876543229', email: 'prasad@owd.gov.in' },
    { contact_id: 'c21', contact_name: 'Assam PWD', contact_type: 'customer', outstanding: '290000.00', outstanding_formatted: '₹2,90,000.00', gstin: '18AAHAP1234U1Z5', billing_address: 'Guwahati, Assam', contact_person: 'Dipak Baruah', phone: '9876543230', email: 'dipak@assampwd.gov.in' },
    { contact_id: 'c22', contact_name: 'Kerala PWD', contact_type: 'customer', outstanding: '430000.00', outstanding_formatted: '₹4,30,000.00', gstin: '32AAIKP2345V2Z6', billing_address: 'Thiruvananthapuram, Kerala', contact_person: 'Nair Kumar', phone: '9876543231', email: 'nair@keralapwd.gov.in' },
    { contact_id: 'c23', contact_name: 'Punjab Mandi Board', contact_type: 'customer', outstanding: '310000.00', outstanding_formatted: '₹3,10,000.00', gstin: '03AAJMB3456W3Z7', billing_address: 'Chandigarh, Punjab', contact_person: 'Harpreet Singh', phone: '9876543232', email: 'harpreet@pmb.gov.in' },
    { contact_id: 'c24', contact_name: 'Haryana PWD', contact_type: 'customer', outstanding: '520000.00', outstanding_formatted: '₹5,20,000.00', gstin: '06AAKHP4567X4Z8', billing_address: 'Panchkula, Haryana', contact_person: 'Amit Sharma', phone: '9876543233', email: 'amit@hpwd.gov.in' },
    { contact_id: 'c25', contact_name: 'Delhi PWD', contact_type: 'customer', outstanding: '980000.00', outstanding_formatted: '₹9,80,000.00', gstin: '07AALDP5678Y5Z9', billing_address: 'New Delhi, Delhi', contact_person: 'Rajesh Gupta', phone: '9876543234', email: 'rajesh@delhipwd.gov.in' },
    { contact_id: 'v1', contact_name: 'Jindal Steel & Power Ltd', contact_type: 'vendor', outstanding: '2500000.00', outstanding_formatted: '₹25,00,000.00', gstin: '23AAJSP1234Z1Z5', billing_address: 'Raigarh, Chhattisgarh', contact_person: 'Naveen Jindal', phone: '9876543301', email: 'procurement@jindalsteel.com' },
    { contact_id: 'v2', contact_name: 'UltraTech Cement Ltd', contact_type: 'vendor', outstanding: '1800000.00', outstanding_formatted: '₹18,00,000.00', gstin: '23AAUTC2345Z2Z6', billing_address: 'Mumbai, Maharashtra', contact_person: 'Kumar Mangalam', phone: '9876543302', email: 'procurement@ultratechcement.com' },
    { contact_id: 'v3', contact_name: 'JSW Steel Ltd', contact_type: 'vendor', outstanding: '3200000.00', outstanding_formatted: '₹32,00,000.00', gstin: '23AAJSW3456Z3Z7', billing_address: 'Vijayanagar, Karnataka', contact_person: 'Sajjan Jindal', phone: '9876543303', email: 'procurement@jswsteel.com' },
    { contact_id: 'v4', contact_name: 'Tata Steel Ltd', contact_type: 'vendor', outstanding: '4100000.00', outstanding_formatted: '₹41,00,000.00', gstin: '23AATSL4567Z4Z8', billing_address: 'Jamshedpur, Jharkhand', contact_person: 'T.V. Narendran', phone: '9876543304', email: 'procurement@tatasteel.com' },
    { contact_id: 'v5', contact_name: 'ACC Limited', contact_type: 'vendor', outstanding: '1500000.00', outstanding_formatted: '₹15,00,000.00', gstin: '23AAACL5678Z5Z9', billing_address: 'Mumbai, Maharashtra', contact_person: 'Neeraj Akhoury', phone: '9876543305', email: 'procurement@acclimited.com' },
    { contact_id: 'v6', contact_name: 'Shree Cement Ltd', contact_type: 'vendor', outstanding: '1200000.00', outstanding_formatted: '₹12,00,000.00', gstin: '23AASCL6789Z6Z0', billing_address: 'Beawar, Rajasthan', contact_person: 'H.M. Bangur', phone: '9876543306', email: 'procurement@shreecement.com' },
    { contact_id: 'v7', contact_name: 'Ambuja Cements Ltd', contact_type: 'vendor', outstanding: '980000.00', outstanding_formatted: '₹9,80,000.00', gstin: '23AAACA7890Z7Z1', billing_address: 'Mumbai, Maharashtra', contact_person: 'Neeraj Akhoury', phone: '9876543307', email: 'procurement@ambujacement.com' },
    { contact_id: 'v8', contact_name: 'Dalmia Cement (Bharat) Ltd', contact_type: 'vendor', outstanding: '750000.00', outstanding_formatted: '₹7,50,000.00', gstin: '23AADCB8901Z8Z2', billing_address: 'New Delhi, Delhi', contact_person: 'Puneet Dalmia', phone: '9876543308', email: 'procurement@dalmiacement.com' },
    { contact_id: 'v9', contact_name: 'India Cements Ltd', contact_type: 'vendor', outstanding: '620000.00', outstanding_formatted: '₹6,20,000.00', gstin: '33AAICL9012Z9Z3', billing_address: 'Chennai, Tamil Nadu', contact_person: 'N. Srinivasan', phone: '9876543309', email: 'procurement@indiacements.com' },
    { contact_id: 'v10', contact_name: 'Ramco Cements Ltd', contact_type: 'vendor', outstanding: '480000.00', outstanding_formatted: '₹4,80,000.00', gstin: '33AARCL0123Z0Z4', billing_address: 'Chennai, Tamil Nadu', contact_person: 'P.R. Venketrama Raja', phone: '9876543310', email: 'procurement@ramcocements.com' },
    { contact_id: 'v11', contact_name: 'Heidelberg Cement India Ltd', contact_type: 'vendor', outstanding: '350000.00', outstanding_formatted: '₹3,50,000.00', gstin: '23AAHCI1234Z1Z5', billing_address: 'Gurugram, Haryana', contact_person: 'Jamshed Cooper', phone: '9876543311', email: 'procurement@heidelbergcement.com' },
    { contact_id: 'v12', contact_name: 'Birla Corporation Ltd', contact_type: 'vendor', outstanding: '280000.00', outstanding_formatted: '₹2,80,000.00', gstin: '23AABIC2345Z2Z6', billing_address: 'Kolkata, West Bengal', contact_person: 'Harsh Lodha', phone: '9876543312', email: 'procurement@birlacorp.com' }
  ],
  items: [
    { item_id: 'i1', name: 'Stone dust', hsn_or_sac: '2517', rate: '950.00', rate_formatted: '₹950.00', unit: 'MT', description: 'Crushed stone dust for concrete' },
    { item_id: 'i2', name: 'River sand', hsn_or_sac: '2505', rate: '1250.00', rate_formatted: '₹1,250.00', unit: 'MT', description: 'Natural river sand for construction' },
    { item_id: 'i3', name: '20mm Aggregate', hsn_or_sac: '2517', rate: '1100.00', rate_formatted: '₹1,100.00', unit: 'MT', description: '20mm crushed stone aggregate' },
    { item_id: 'i4', name: '10mm Aggregate', hsn_or_sac: '2517', rate: '1200.00', rate_formatted: '₹1,200.00', unit: 'MT', description: '10mm crushed stone aggregate' },
    { item_id: 'i5', name: 'M-Sand', hsn_or_sac: '2517', rate: '980.00', rate_formatted: '₹980.00', unit: 'MT', description: 'Manufactured sand for concrete' },
    { item_id: 'i6', name: 'TMT Steel 8mm', hsn_or_sac: '7214', rate: '58000.00', rate_formatted: '₹58,000.00', unit: 'MT', description: 'Fe500 TMT Steel bars 8mm' },
    { item_id: 'i7', name: 'TMT Steel 10mm', hsn_or_sac: '7214', rate: '57000.00', rate_formatted: '₹57,000.00', unit: 'MT', description: 'Fe500 TMT Steel bars 10mm' },
    { item_id: 'i8', name: 'TMT Steel 12mm', hsn_or_sac: '7214', rate: '56000.00', rate_formatted: '₹56,000.00', unit: 'MT', description: 'Fe500 TMT Steel bars 12mm' },
    { item_id: 'i9', name: 'TMT Steel 16mm', hsn_or_sac: '7214', rate: '55000.00', rate_formatted: '₹55,000.00', unit: 'MT', description: 'Fe500 TMT Steel bars 16mm' },
    { item_id: 'i10', name: 'TMT Steel 20mm', hsn_or_sac: '7214', rate: '54000.00', rate_formatted: '₹54,000.00', unit: 'MT', description: 'Fe500 TMT Steel bars 20mm' },
    { item_id: 'i11', name: 'TMT Steel 25mm', hsn_or_sac: '7214', rate: '53500.00', rate_formatted: '₹53,500.00', unit: 'MT', description: 'Fe500 TMT Steel bars 25mm' },
    { item_id: 'i11', name: 'TMT Steel 32mm', hsn_or_sac: '7214', rate: '53000.00', rate_formatted: '₹53,000.00', unit: 'MT', description: 'Fe500 TMT Steel bars 32mm' },
    { item_id: 'i12', name: 'OPC Cement 53 Grade', hsn_or_sac: '2523', rate: '380.00', rate_formatted: '₹380.00', unit: 'Bag', description: 'Ordinary Portland Cement 53 Grade' },
    { item_id: 'i13', name: 'PPC Cement', hsn_or_sac: '2523', rate: '340.00', rate_formatted: '₹340.00', unit: 'Bag', description: 'Portland Pozzolana Cement' },
    { item_id: 'i14', name: 'PSC Cement', hsn_or_sac: '2523', rate: '360.00', rate_formatted: '₹360.00', unit: 'Bag', description: 'Portland Slag Cement' },
    { item_id: 'i15', name: 'White Cement', hsn_or_sac: '2523', rate: '650.00', rate_formatted: '₹650.00', unit: 'Bag', description: 'White Portland Cement' },
    { item_id: 'i16', name: 'Ready Mix Concrete M20', hsn_or_sac: '9954', rate: '4200.00', rate_formatted: '₹4,200.00', unit: 'Cum', description: 'RMC M20 Grade Concrete' },
    { item_id: 'i17', name: 'Ready Mix Concrete M25', hsn_or_sac: '9954', rate: '4500.00', rate_formatted: '₹4,500.00', unit: 'Cum', description: 'RMC M25 Grade Concrete' },
    { item_id: 'i18', name: 'Ready Mix Concrete M30', hsn_or_sac: '9954', rate: '4800.00', rate_formatted: '₹4,800.00', unit: 'Cum', description: 'RMC M30 Grade Concrete' },
    { item_id: 'i19', name: 'Ready Mix Concrete M35', hsn_or_sac: '9954', rate: '5100.00', rate_formatted: '₹5,100.00', unit: 'Cum', description: 'RMC M35 Grade Concrete' },
    { item_id: 'i20', name: 'Ready Mix Concrete M40', hsn_or_sac: '9954', rate: '5400.00', rate_formatted: '₹5,400.00', unit: 'Cum', description: 'RMC M40 Grade Concrete' },
    { item_id: 'i21', name: 'Fly Ash', hsn_or_sac: '2621', rate: '1500.00', rate_formatted: '₹1,500.00', unit: 'MT', description: 'Class F Fly Ash for concrete' },
    { item_id: 'i22', name: 'GGBS', hsn_or_sac: '2618', rate: '2800.00', rate_formatted: '₹2,800.00', unit: 'MT', description: 'Ground Granulated Blast Furnace Slag' },
    { item_id: 'i23', name: 'Silica Fume', hsn_or_sac: '3802', rate: '12000.00', rate_formatted: '₹12,000.00', unit: 'MT', description: 'Microsilica for high strength concrete' },
    { item_id: 'i24', name: 'Superplasticizer', hsn_or_sac: '3824', rate: '180.00', rate_formatted: '₹180.00', unit: 'Ltr', description: 'Polycarboxylate Ether Superplasticizer' },
    { item_id: 'i25', name: 'Retarder', hsn_or_sac: '3824', rate: '150.00', rate_formatted: '₹150.00', unit: 'Ltr', description: 'Concrete Retarding Admixture' },
    { item_id: 'i26', name: 'Accelerator', hsn_or_sac: '3824', rate: '160.00', rate_formatted: '₹160.00', unit: 'Ltr', description: 'Concrete Accelerating Admixture' },
    { item_id: 'i27', name: 'Waterproofing Compound', hsn_or_sac: '3824', rate: '220.00', rate_formatted: '₹220.00', unit: 'Kg', description: 'Integral Waterproofing Admixture' },
    { item_id: 'i28', name: 'Curing Compound', hsn_or_sac: '3824', rate: '180.00', rate_formatted: '₹180.00', unit: 'Ltr', description: 'Concrete Curing Compound' },
    { item_id: 'i29', name: 'Formwork Release Agent', hsn_or_sac: '3824', rate: '95.00', rate_formatted: '₹95.00', unit: 'Ltr', description: 'Mould Release Agent for Formwork' },
    { item_id: 'i30', name: 'Reinforcement Coupler', hsn_or_sac: '7318', rate: '45.00', rate_formatted: '₹45.00', unit: 'Pc', description: 'Mechanical Rebar Coupler' },
    { item_id: 'i31', name: 'Anchor Bolt', hsn_or_sac: '7318', rate: '85.00', rate_formatted: '₹85.00', unit: 'Pc', description: 'Foundation Anchor Bolt' },
    { item_id: 'i32', name: 'HDPE Pipe 110mm', hsn_or_sac: '3917', rate: '180.00', rate_formatted: '₹180.00', unit: 'Mtr', description: 'HDPE Drainage Pipe 110mm' },
    { item_id: 'i33', name: 'HDPE Pipe 160mm', hsn_or_sac: '3917', rate: '320.00', rate_formatted: '₹320.00', unit: 'Mtr', description: 'HDPE Drainage Pipe 160mm' },
    { item_id: 'i34', name: 'RCC Pipe NP2 300mm', hsn_or_sac: '6903', rate: '850.00', rate_formatted: '₹850.00', unit: 'Mtr', description: 'NP2 Class RCC Hume Pipe 300mm' },
    { item_id: 'i35', name: 'RCC Pipe NP3 450mm', hsn_or_sac: '6903', rate: '1450.00', rate_formatted: '₹1,450.00', unit: 'Mtr', description: 'NP3 Class RCC Hume Pipe 450mm' },
    { item_id: 'i36', name: 'RCC Pipe NP4 600mm', hsn_or_sac: '6903', rate: '2200.00', rate_formatted: '₹2,200.00', unit: 'Mtr', description: 'NP4 Class RCC Hume Pipe 600mm' },
    { item_id: 'i37', name: 'Geotextile 200 GSM', hsn_or_sac: '5603', rate: '45.00', rate_formatted: '₹45.00', unit: 'Sqm', description: 'Non-Woven Geotextile 200 GSM' },
    { item_id: 'i38', name: 'Geogrid Uniaxial', hsn_or_sac: '5603', rate: '120.00', rate_formatted: '₹120.00', unit: 'Sqm', description: 'Uniaxial Geogrid for Reinforcement' },
    { item_id: 'i39', name: 'HDPE Geomembrane 1.5mm', hsn_or_sac: '3921', rate: '280.00', rate_formatted: '₹280.00', unit: 'Sqm', description: 'HDPE Geomembrane 1.5mm Thick' },
    { item_id: 'i40', name: 'PVC Waterstop', hsn_or_sac: '3916', rate: '180.00', rate_formatted: '₹180.00', unit: 'Mtr', description: 'PVC Waterstop for Construction Joints' }
  ],
  taxes: [
    { tax_id: 'gst0', tax_name: 'GST 0% (Exempt)', tax_percentage: '0.000', tax_type: 'exempt', cgst_percentage: '0.000', sgst_percentage: '0.000', igst_percentage: '0.000' },
    { tax_id: 'gst5', tax_name: 'GST 5%', tax_percentage: '5.000', tax_type: 'cgst_sgst', cgst_percentage: '2.500', sgst_percentage: '2.500', igst_percentage: '5.000' },
    { tax_id: 'gst12', tax_name: 'GST 12%', tax_percentage: '12.000', tax_type: 'cgst_sgst', cgst_percentage: '6.000', sgst_percentage: '6.000', igst_percentage: '12.000' },
    { tax_id: 'gst18', tax_name: 'GST 18%', tax_percentage: '18.000', tax_type: 'cgst_sgst', cgst_percentage: '9.000', sgst_percentage: '9.000', igst_percentage: '18.000' },
    { tax_id: 'gst28', tax_name: 'GST 28%', tax_percentage: '28.000', tax_type: 'cgst_sgst', cgst_percentage: '14.000', sgst_percentage: '14.000', igst_percentage: '28.000' },
    { tax_id: 'igst5', tax_name: 'IGST 5% (Inter-state)', tax_percentage: '5.000', tax_type: 'igst', cgst_percentage: '0.000', sgst_percentage: '0.000', igst_percentage: '5.000' },
    { tax_id: 'igst12', tax_name: 'IGST 12% (Inter-state)', tax_percentage: '12.000', tax_type: 'igst', cgst_percentage: '0.000', sgst_percentage: '0.000', igst_percentage: '12.000' },
    { tax_id: 'igst18', tax_name: 'IGST 18% (Inter-state)', tax_percentage: '18.000', tax_type: 'igst', cgst_percentage: '0.000', sgst_percentage: '0.000', igst_percentage: '18.000' },
    { tax_id: 'igst28', tax_name: 'IGST 28% (Inter-state)', tax_percentage: '28.000', tax_type: 'igst', cgst_percentage: '0.000', sgst_percentage: '0.000', igst_percentage: '28.000' },
    { tax_id: 'cgst2_5_sgst2_5', tax_name: 'CGST 2.5% + SGST 2.5%', tax_percentage: '5.000', tax_type: 'cgst_sgst', cgst_percentage: '2.500', sgst_percentage: '2.500', igst_percentage: '0.000' },
    { tax_id: 'cgst6_sgst6', tax_name: 'CGST 6% + SGST 6%', tax_percentage: '12.000', tax_type: 'cgst_sgst', cgst_percentage: '6.000', sgst_percentage: '6.000', igst_percentage: '0.000' },
    { tax_id: 'cgst9_sgst9', tax_name: 'CGST 9% + SGST 9%', tax_percentage: '18.000', tax_type: 'cgst_sgst', cgst_percentage: '9.000', sgst_percentage: '9.000', igst_percentage: '0.000' },
    { tax_id: 'cgst14_sgst14', tax_name: 'CGST 14% + SGST 14%', tax_percentage: '28.000', tax_type: 'cgst_sgst', cgst_percentage: '14.000', sgst_percentage: '14.000', igst_percentage: '0.000' }
  ],
  invoices: [
    { invoice_id: 'inv-golden', invoice_number: 'INV-KE-270031', customer_name: 'Dilip Buildcon Ltd', customer_id: 'c1', total: '64944.84', total_formatted: '₹64,944.84', balance: '64944.84', balance_formatted: '₹64,944.84', status: 'overdue', date: '2026-08-15', due_date: '2026-09-14', tax_id: 'gst18', line_items: [{ item_id: 'i6', quantity: '2.5', rate: '58000.00', tax_id: 'gst18' }, { item_id: 'i12', quantity: '50', rate: '380.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-001', invoice_number: 'INV-2026-0001', customer_name: 'Apex Infra', customer_id: 'c2', total: '18400.00', total_formatted: '₹18,400.00', balance: '18400.00', balance_formatted: '₹18,400.00', status: 'sent', date: '2026-10-01', due_date: '2026-10-31', tax_id: 'gst18', line_items: [{ item_id: 'i1', quantity: '10', rate: '950.00', tax_id: 'gst18' }, { item_id: 'i2', quantity: '5', rate: '1250.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-002', invoice_number: 'INV-2026-0002', customer_name: 'Narmada Projects', customer_id: 'c3', total: '9080.00', total_formatted: '₹9,080.00', balance: '9080.00', balance_formatted: '₹9,080.00', status: 'draft', date: '2026-10-15', due_date: '2026-11-14', tax_id: 'gst18', line_items: [{ item_id: 'i3', quantity: '20', rate: '1100.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-003', invoice_number: 'INV-2026-0003', customer_name: 'Vindhya Construction', customer_id: 'c4', total: '125000.00', total_formatted: '₹1,25,000.00', balance: '125000.00', balance_formatted: '₹1,25,000.00', status: 'sent', date: '2026-09-20', due_date: '2026-10-20', tax_id: 'gst18', line_items: [{ item_id: 'i8', quantity: '50', rate: '56000.00', tax_id: 'gst18' }, { item_id: 'i16', quantity: '30', rate: '4200.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-004', invoice_number: 'INV-2026-0004', customer_name: 'Satpura Builders', customer_id: 'c5', total: '56700.50', total_formatted: '₹56,700.50', balance: '56700.50', balance_formatted: '₹56,700.50', status: 'overdue', date: '2026-08-10', due_date: '2026-09-09', tax_id: 'gst18', line_items: [{ item_id: 'i9', quantity: '100', rate: '55000.00', tax_id: 'gst18' }, { item_id: 'i17', quantity: '20', rate: '4500.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-005', invoice_number: 'INV-2026-0005', customer_name: 'Mahakoshal Enterprises', customer_id: 'c6', total: '234000.00', total_formatted: '₹2,34,000.00', balance: '234000.00', balance_formatted: '₹2,34,000.00', status: 'sent', date: '2026-10-05', due_date: '2026-11-04', tax_id: 'gst18', line_items: [{ item_id: 'i10', quantity: '40', rate: '54000.00', tax_id: 'gst18' }, { item_id: 'i18', quantity: '25', rate: '4800.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-006', invoice_number: 'INV-2026-0006', customer_name: 'Bundelkhand Infra', customer_id: 'c7', total: '89200.75', total_formatted: '₹89,200.75', balance: '89200.75', balance_formatted: '₹89,200.75', status: 'paid', date: '2026-07-20', due_date: '2026-08-19', tax_id: 'gst18', line_items: [{ item_id: 'i7', quantity: '25', rate: '57000.00', tax_id: 'gst18' }, { item_id: 'i20', quantity: '15', rate: '5400.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-007', invoice_number: 'INV-2026-0007', customer_name: 'Malwa Construction Co', customer_id: 'c8', total: '156800.25', total_formatted: '₹1,56,800.25', balance: '0.00', balance_formatted: '₹0.00', status: 'paid', date: '2026-06-15', due_date: '2026-07-15', tax_id: 'gst18', line_items: [{ item_id: 'i12', quantity: '200', rate: '380.00', tax_id: 'gst18' }, { item_id: 'i21', quantity: '50', rate: '1500.00', tax_id: 'gst5' }] },
    { invoice_id: 'inv-008', invoice_number: 'INV-2026-0008', customer_name: 'Nimar Projects Ltd', customer_id: 'c9', total: '45300.00', total_formatted: '₹45,300.00', balance: '45300.00', balance_formatted: '₹45,300.00', status: 'overdue', date: '2026-08-25', due_date: '2026-09-24', tax_id: 'gst12', line_items: [{ item_id: 'i2', quantity: '30', rate: '1250.00', tax_id: 'gst12' }, { item_id: 'i4', quantity: '25', rate: '1200.00', tax_id: 'gst12' }] },
    { invoice_id: 'inv-009', invoice_number: 'INV-2026-0009', customer_name: 'Chambal Builders', customer_id: 'c10', total: '201500.00', total_formatted: '₹2,01,500.00', balance: '201500.00', balance_formatted: '₹2,01,500.00', status: 'sent', date: '2026-09-10', due_date: '2026-10-10', tax_id: 'gst18', line_items: [{ item_id: 'i9', quantity: '100', rate: '55000.00', tax_id: 'gst18' }, { item_id: 'i18', quantity: '20', rate: '4800.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-010', invoice_number: 'INV-2026-0010', customer_name: 'Maharashtra State Road Dev Corp', customer_id: 'c11', total: '500000.00', total_formatted: '₹5,00,000.00', balance: '500000.00', balance_formatted: '₹5,00,000.00', status: 'sent', date: '2026-10-01', due_date: '2026-11-30', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '150', rate: '56000.00', tax_id: 'igst18' }, { item_id: 'i19', quantity: '80', rate: '5100.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-011', invoice_number: 'INV-2026-0011', customer_name: 'Gujarat Urban Dev Company', customer_id: 'c12', total: '750000.00', total_formatted: '₹7,50,000.00', balance: '750000.00', balance_formatted: '₹7,50,000.00', status: 'draft', date: '2026-10-10', due_date: '2026-12-09', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '100', rate: '54000.00', tax_id: 'igst18' }, { item_id: 'i22', quantity: '40', rate: '2800.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-012', invoice_number: 'INV-2026-0012', customer_name: 'Rajasthan State Highway Auth', customer_id: 'c13', total: '1200000.00', total_formatted: '₹12,00,000.00', balance: '1200000.00', balance_formatted: '₹12,00,000.00', status: 'sent', date: '2026-09-01', due_date: '2026-10-31', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '300', rate: '55000.00', tax_id: 'igst18' }, { item_id: 'i17', quantity: '50', rate: '4500.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-013', invoice_number: 'INV-2026-0013', customer_name: 'UP Expressways Industrial Dev', customer_id: 'c14', total: '950000.00', total_formatted: '₹9,50,000.00', balance: '950000.00', balance_formatted: '₹9,50,000.00', status: 'overdue', date: '2026-07-15', due_date: '2026-08-14', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '200', rate: '54000.00', tax_id: 'igst18' }, { item_id: 'i20', quantity: '40', rate: '5400.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-014', invoice_number: 'INV-2026-0014', customer_name: 'Bihar Road Construction Dept', customer_id: 'c15', total: '680000.00', total_formatted: '₹6,80,000.00', balance: '680000.00', balance_formatted: '₹6,80,000.00', status: 'sent', date: '2026-08-01', due_date: '2026-09-30', tax_id: 'igst18', line_items: [{ item_id: 'i11', quantity: '100', rate: '53500.00', tax_id: 'igst18' }, { item_id: 'i23', quantity: '20', rate: '12000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-015', invoice_number: 'INV-2026-0015', customer_name: 'Karnataka PWD', customer_id: 'c16', total: '1100000.00', total_formatted: '₹11,00,000.00', balance: '1100000.00', balance_formatted: '₹11,00,000.00', status: 'sent', date: '2026-09-20', due_date: '2026-11-19', tax_id: 'igst18', line_items: [{ item_id: 'i12', quantity: '500', rate: '380.00', tax_id: 'igst18' }, { item_id: 'i24', quantity: '100', rate: '180.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-016', invoice_number: 'INV-2026-0016', customer_name: 'Tamil Nadu Road Dev Corp', customer_id: 'c17', total: '870000.00', total_formatted: '₹8,70,000.00', balance: '870000.00', balance_formatted: '₹8,70,000.00', status: 'paid', date: '2026-05-01', due_date: '2026-06-30', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '200', rate: '56000.00', tax_id: 'igst18' }, { item_id: 'i25', quantity: '80', rate: '160.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-017', invoice_number: 'INV-2026-0017', customer_name: 'Telangana R&B Dept', customer_id: 'c18', total: '720000.00', total_formatted: '₹7,20,000.00', balance: '720000.00', balance_formatted: '₹7,20,000.00', status: 'sent', date: '2026-10-10', due_date: '2026-12-09', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '150', rate: '55000.00', tax_id: 'igst18' }, { item_id: 'i26', quantity: '60', rate: '150.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-018', invoice_number: 'INV-2026-0018', customer_name: 'West Bengal Highway Dept', customer_id: 'c19', total: '540000.00', total_formatted: '₹5,40,000.00', balance: '540000.00', balance_formatted: '₹5,40,000.00', status: 'sent', date: '2026-09-15', due_date: '2026-11-14', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '150', rate: '54000.00', tax_id: 'igst18' }, { item_id: 'i27', quantity: '40', rate: '220.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-019', invoice_number: 'INV-2026-0019', customer_name: 'Odisha Works Dept', customer_id: 'c20', total: '380000.00', total_formatted: '₹3,80,000.00', balance: '380000.00', balance_formatted: '₹3,80,000.00', status: 'overdue', date: '2026-07-25', due_date: '2026-08-24', tax_id: 'igst12', line_items: [{ item_id: 'i3', quantity: '200', rate: '1100.00', tax_id: 'igst12' }, { item_id: 'i28', quantity: '50', rate: '95.00', tax_id: 'igst12' }] },
    { invoice_id: 'inv-020', invoice_number: 'INV-2026-0020', customer_name: 'Assam PWD', customer_id: 'c21', total: '290000.00', total_formatted: '₹2,90,000.00', balance: '290000.00', balance_formatted: '₹2,90,000.00', status: 'sent', date: '2026-10-20', due_date: '2026-12-19', tax_id: 'igst12', line_items: [{ item_id: 'i4', quantity: '150', rate: '1200.00', tax_id: 'igst12' }, { item_id: 'i29', quantity: '30', rate: '45.00', tax_id: 'igst12' }] },
    { invoice_id: 'inv-021', invoice_number: 'INV-2026-0021', customer_name: 'Kerala PWD', customer_id: 'c22', total: '430000.00', total_formatted: '₹4,30,000.00', balance: '430000.00', balance_formatted: '₹4,30,000.00', status: 'sent', date: '2026-09-01', due_date: '2026-10-31', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '100', rate: '56000.00', tax_id: 'igst18' }, { item_id: 'i25', quantity: '50', rate: '160.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-022', invoice_number: 'INV-2026-0022', customer_name: 'Punjab Mandi Board', customer_id: 'c23', total: '310000.00', total_formatted: '₹3,10,000.00', balance: '310000.00', balance_formatted: '₹3,10,000.00', status: 'sent', date: '2026-09-10', due_date: '2026-10-31', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '100', rate: '54000.00', tax_id: 'igst18' }, { item_id: 'i22', quantity: '20', rate: '2800.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-023', invoice_number: 'INV-2026-0023', customer_name: 'Haryana PWD', customer_id: 'c24', total: '520000.00', total_formatted: '₹5,20,000.00', balance: '520000.00', balance_formatted: '₹5,20,000.00', status: 'overdue', date: '2026-08-20', due_date: '2026-09-20', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '120', rate: '55000.00', tax_id: 'igst18' }, { item_id: 'i18', quantity: '30', rate: '4800.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-024', invoice_number: 'INV-2026-0024', customer_name: 'Delhi PWD', customer_id: 'c25', total: '980000.00', total_formatted: '₹9,80,000.00', balance: '980000.00', balance_formatted: '₹9,80,000.00', status: 'sent', date: '2026-10-05', due_date: '2026-12-04', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '200', rate: '54000.00', tax_id: 'igst18' }, { item_id: 'i24', quantity: '50', rate: '180.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-025', invoice_number: 'INV-2026-0025', customer_name: 'Apex Infra', customer_id: 'c2', total: '25000.00', total_formatted: '₹25,000.00', balance: '25000.00', balance_formatted: '₹25,000.00', status: 'draft', date: '2026-10-20', due_date: '2026-11-20', tax_id: 'gst18', line_items: [{ item_id: 'i1', quantity: '10', rate: '950.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-026', invoice_number: 'INV-2026-0026', customer_name: 'Narmada Projects', customer_id: 'c3', total: '15000.00', total_formatted: '₹15,000.00', balance: '15000.00', balance_formatted: '₹15,000.00', status: 'draft', date: '2026-10-22', due_date: '2026-11-21', tax_id: 'gst18', line_items: [{ item_id: 'i3', quantity: '15', rate: '1100.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-027', invoice_number: 'INV-2026-0027', customer_name: 'Vindhya Construction', customer_id: 'c4', total: '85000.00', total_formatted: '₹85,000.00', balance: '85000.00', balance_formatted: '₹85,000.00', status: 'sent', date: '2026-09-25', due_date: '2026-10-25', tax_id: 'gst18', line_items: [{ item_id: 'i8', quantity: '15', rate: '56000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-028', invoice_number: 'INV-2026-0028', customer_name: 'Satpura Builders', customer_id: 'c5', total: '42000.00', total_formatted: '₹42,000.00', balance: '42000.00', balance_formatted: '₹42,000.00', status: 'overdue', date: '2026-08-15', due_date: '2026-09-14', tax_id: 'gst18', line_items: [{ item_id: 'i9', quantity: '50', rate: '55000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-029', invoice_number: 'INV-2026-0029', customer_name: 'Mahakoshal Enterprises', customer_id: 'c6', total: '120000.00', total_formatted: '₹1,20,000.00', balance: '120000.00', balance_formatted: '₹1,20,000.00', status: 'sent', date: '2026-10-10', due_date: '2026-11-09', tax_id: 'gst18', line_items: [{ item_id: 'i10', quantity: '20', rate: '54000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-030', invoice_number: 'INV-2026-0030', customer_name: 'Bundelkhand Infra', customer_id: 'c7', total: '65000.00', total_formatted: '₹65,000.00', balance: '65000.00', balance_formatted: '₹65,000.00', status: 'paid', date: '2026-07-25', due_date: '2026-08-24', tax_id: 'gst18', line_items: [{ item_id: 'i7', quantity: '20', rate: '57000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-031', invoice_number: 'INV-2026-0031', customer_name: 'Malwa Construction Co', customer_id: 'c8', total: '95000.00', total_formatted: '₹95,000.00', balance: '95000.00', balance_formatted: '₹95,000.00', status: 'sent', date: '2026-06-20', due_date: '2026-07-20', tax_id: 'gst18', line_items: [{ item_id: 'i12', quantity: '100', rate: '380.00', tax_id: 'gst18' }, { item_id: 'i21', quantity: '20', rate: '1500.00', tax_id: 'gst5' }] },
    { invoice_id: 'inv-032', invoice_number: 'INV-2026-0032', customer_name: 'Nimar Projects Ltd', customer_id: 'c9', total: '28000.00', total_formatted: '₹28,000.00', balance: '28000.00', balance_formatted: '₹28,000.00', status: 'overdue', date: '2026-08-20', due_date: '2026-09-19', tax_id: 'gst12', line_items: [{ item_id: 'i2', quantity: '15', rate: '1250.00', tax_id: 'gst12' }] },
    { invoice_id: 'inv-033', invoice_number: 'INV-2026-0033', customer_name: 'Chambal Builders', customer_id: 'c10', total: '110000.00', total_formatted: '₹1,10,000.00', balance: '110000.00', balance_formatted: '₹1,10,000.00', status: 'sent', date: '2026-09-05', due_date: '2026-10-05', tax_id: 'gst18', line_items: [{ item_id: 'i9', quantity: '50', rate: '55000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-034', invoice_number: 'INV-2026-0034', customer_name: 'Maharashtra State Road Dev Corp', customer_id: 'c11', total: '250000.00', total_formatted: '₹2,50,000.00', balance: '250000.00', balance_formatted: '₹2,50,000.00', status: 'sent', date: '2026-10-15', due_date: '2026-12-14', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '50', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-035', invoice_number: 'INV-2026-0035', customer_name: 'Gujarat Urban Dev Company', customer_id: 'c12', total: '350000.00', total_formatted: '₹3,50,000.00', balance: '350000.00', balance_formatted: '₹3,50,000.00', status: 'draft', date: '2026-10-25', due_date: '2026-12-24', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '50', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-036', invoice_number: 'INV-2026-0036', customer_name: 'Rajasthan State Highway Auth', customer_id: 'c13', total: '600000.00', total_formatted: '₹6,00,000.00', balance: '600000.00', balance_formatted: '₹6,00,000.00', status: 'sent', date: '2026-09-10', due_date: '2026-11-09', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '150', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-037', invoice_number: 'INV-2026-0037', customer_name: 'UP Expressways Industrial Dev', customer_id: 'c14', total: '450000.00', total_formatted: '₹4,50,000.00', balance: '450000.00', balance_formatted: '₹4,50,000.00', status: 'overdue', date: '2026-07-20', due_date: '2026-08-19', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '100', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-038', invoice_number: 'INV-2026-0038', customer_name: 'Bihar Road Construction Dept', customer_id: 'c15', total: '320000.00', total_formatted: '₹3,20,000.00', balance: '320000.00', balance_formatted: '₹3,20,000.00', status: 'sent', date: '2026-08-10', due_date: '2026-10-09', tax_id: 'igst18', line_items: [{ item_id: 'i11', quantity: '50', rate: '53500.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-039', invoice_number: 'INV-2026-0039', customer_name: 'Karnataka PWD', customer_id: 'c16', total: '550000.00', total_formatted: '₹5,50,000.00', balance: '550000.00', balance_formatted: '₹5,50,000.00', status: 'sent', date: '2026-09-25', due_date: '2026-11-24', tax_id: 'igst18', line_items: [{ item_id: 'i12', quantity: '200', rate: '380.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-040', invoice_number: 'INV-2026-0040', customer_name: 'Tamil Nadu Road Dev Corp', customer_id: 'c17', total: '420000.00', total_formatted: '₹4,20,000.00', balance: '420000.00', balance_formatted: '₹4,20,000.00', status: 'paid', date: '2026-05-15', due_date: '2026-07-14', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '100', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-041', invoice_number: 'INV-2026-0041', customer_name: 'Telangana R&B Dept', customer_id: 'c18', total: '380000.00', total_formatted: '₹3,80,000.00', balance: '380000.00', balance_formatted: '₹3,80,000.00', status: 'sent', date: '2026-10-15', due_date: '2026-12-14', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '50', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-042', invoice_number: 'INV-2026-0042', customer_name: 'West Bengal Highway Dept', customer_id: 'c19', total: '280000.00', total_formatted: '₹2,80,000.00', balance: '280000.00', balance_formatted: '₹2,80,000.00', status: 'sent', date: '2026-09-20', due_date: '2026-11-19', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '50', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-043', invoice_number: 'INV-2026-0043', customer_name: 'Odisha Works Dept', customer_id: 'c20', total: '180000.00', total_formatted: '₹1,80,000.00', balance: '180000.00', balance_formatted: '₹1,80,000.00', status: 'overdue', date: '2026-07-30', due_date: '2026-08-29', tax_id: 'igst12', line_items: [{ item_id: 'i3', quantity: '100', rate: '1100.00', tax_id: 'igst12' }] },
    { invoice_id: 'inv-044', invoice_number: 'INV-2026-0044', customer_name: 'Assam PWD', customer_id: 'c21', total: '140000.00', total_formatted: '₹1,40,000.00', balance: '140000.00', balance_formatted: '₹1,40,000.00', status: 'sent', date: '2026-10-25', due_date: '2026-12-24', tax_id: 'igst12', line_items: [{ item_id: 'i4', quantity: '70', rate: '1200.00', tax_id: 'igst12' }] },
    { invoice_id: 'inv-045', invoice_number: 'INV-2026-0045', customer_name: 'Kerala PWD', customer_id: 'c22', total: '220000.00', total_formatted: '₹2,20,000.00', balance: '220000.00', balance_formatted: '₹2,20,000.00', status: 'sent', date: '2026-09-05', due_date: '2026-11-04', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '50', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-046', invoice_number: 'INV-2026-0046', customer_name: 'Punjab Mandi Board', customer_id: 'c23', total: '160000.00', total_formatted: '₹1,60,000.00', balance: '160000.00', balance_formatted: '₹1,60,000.00', status: 'sent', date: '2026-09-15', due_date: '2026-10-31', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '50', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-047', invoice_number: 'INV-2026-0047', customer_name: 'Haryana PWD', customer_id: 'c24', total: '260000.00', total_formatted: '₹2,60,000.00', balance: '260000.00', balance_formatted: '₹2,60,000.00', status: 'overdue', date: '2026-08-25', due_date: '2026-09-24', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '60', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-048', invoice_number: 'INV-2026-0048', customer_name: 'Delhi PWD', customer_id: 'c25', total: '480000.00', total_formatted: '₹4,80,000.00', balance: '480000.00', balance_formatted: '₹4,80,000.00', status: 'sent', date: '2026-10-10', due_date: '2026-12-09', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '100', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-049', invoice_number: 'INV-2026-0049', customer_name: 'Apex Infra', customer_id: 'c2', total: '12000.00', total_formatted: '₹12,000.00', balance: '12000.00', balance_formatted: '₹12,000.00', status: 'draft', date: '2026-10-25', due_date: '2026-11-24', tax_id: 'gst18', line_items: [{ item_id: 'i1', quantity: '5', rate: '950.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-050', invoice_number: 'INV-2026-0050', customer_name: 'Narmada Projects', customer_id: 'c3', total: '8000.00', total_formatted: '₹8,000.00', balance: '8000.00', balance_formatted: '₹8,000.00', status: 'draft', date: '2026-10-27', due_date: '2026-11-26', tax_id: 'gst18', line_items: [{ item_id: 'i3', quantity: '8', rate: '1100.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-051', invoice_number: 'INV-2026-0051', customer_name: 'Vindhya Construction', customer_id: 'c4', total: '45000.00', total_formatted: '₹45,000.00', balance: '45000.00', balance_formatted: '₹45,000.00', status: 'sent', date: '2026-09-28', due_date: '2026-10-28', tax_id: 'gst18', line_items: [{ item_id: 'i8', quantity: '8', rate: '56000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-052', invoice_number: 'INV-2026-0052', customer_name: 'Satpura Builders', customer_id: 'c5', total: '22000.00', total_formatted: '₹22,000.00', balance: '22000.00', balance_formatted: '₹22,000.00', status: 'overdue', date: '2026-08-18', due_date: '2026-09-17', tax_id: 'gst18', line_items: [{ item_id: 'i9', quantity: '20', rate: '55000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-053', invoice_number: 'INV-2026-0053', customer_name: 'Mahakoshal Enterprises', customer_id: 'c6', total: '65000.00', total_formatted: '₹65,000.00', balance: '65000.00', balance_formatted: '₹65,000.00', status: 'sent', date: '2026-10-12', due_date: '2026-11-11', tax_id: 'gst18', line_items: [{ item_id: 'i10', quantity: '10', rate: '54000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-054', invoice_number: 'INV-2026-0054', customer_name: 'Bundelkhand Infra', customer_id: 'c7', total: '35000.00', total_formatted: '₹35,000.00', balance: '35000.00', balance_formatted: '₹35,000.00', status: 'paid', date: '2026-07-28', due_date: '2026-08-27', tax_id: 'gst18', line_items: [{ item_id: 'i7', quantity: '10', rate: '57000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-055', invoice_number: 'INV-2026-0055', customer_name: 'Malwa Construction Co', customer_id: 'c8', total: '50000.00', total_formatted: '₹50,000.00', balance: '50000.00', balance_formatted: '₹50,000.00', status: 'sent', date: '2026-06-25', due_date: '2026-07-25', tax_id: 'gst18', line_items: [{ item_id: 'i12', quantity: '50', rate: '380.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-056', invoice_number: 'INV-2026-0056', customer_name: 'Nimar Projects Ltd', customer_id: 'c9', total: '15000.00', total_formatted: '₹15,000.00', balance: '15000.00', balance_formatted: '₹15,000.00', status: 'overdue', date: '2026-08-22', due_date: '2026-09-21', tax_id: 'gst12', line_items: [{ item_id: 'i2', quantity: '8', rate: '1250.00', tax_id: 'gst12' }] },
    { invoice_id: 'inv-057', invoice_number: 'INV-2026-0057', customer_name: 'Chambal Builders', customer_id: 'c10', total: '55000.00', total_formatted: '₹55,000.00', balance: '55000.00', balance_formatted: '₹55,000.00', status: 'sent', date: '2026-09-08', due_date: '2026-10-08', tax_id: 'gst18', line_items: [{ item_id: 'i9', quantity: '25', rate: '55000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-058', invoice_number: 'INV-2026-0058', customer_name: 'Maharashtra State Road Dev Corp', customer_id: 'c11', total: '120000.00', total_formatted: '₹1,20,000.00', balance: '120000.00', balance_formatted: '₹1,20,000.00', status: 'sent', date: '2026-10-18', due_date: '2026-12-17', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '25', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-059', invoice_number: 'INV-2026-0059', customer_name: 'Gujarat Urban Dev Company', customer_id: 'c12', total: '180000.00', total_formatted: '₹1,80,000.00', balance: '180000.00', balance_formatted: '₹1,80,000.00', status: 'draft', date: '2026-10-28', due_date: '2026-12-27', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '25', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-060', invoice_number: 'INV-2026-0060', customer_name: 'Rajasthan State Highway Auth', customer_id: 'c13', total: '300000.00', total_formatted: '₹3,00,000.00', balance: '300000.00', balance_formatted: '₹3,00,000.00', status: 'sent', date: '2026-09-12', due_date: '2026-11-11', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '75', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-061', invoice_number: 'INV-2026-0061', customer_name: 'UP Expressways Industrial Dev', customer_id: 'c14', total: '220000.00', total_formatted: '₹2,20,000.00', balance: '220000.00', balance_formatted: '₹2,20,000.00', status: 'overdue', date: '2026-07-22', due_date: '2026-08-21', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '50', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-062', invoice_number: 'INV-2026-0062', customer_name: 'Bihar Road Construction Dept', customer_id: 'c15', total: '160000.00', total_formatted: '₹1,60,000.00', balance: '160000.00', balance_formatted: '₹1,60,000.00', status: 'sent', date: '2026-08-05', due_date: '2026-10-04', tax_id: 'igst18', line_items: [{ item_id: 'i11', quantity: '25', rate: '53500.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-063', invoice_number: 'INV-2026-0063', customer_name: 'Karnataka PWD', customer_id: 'c16', total: '280000.00', total_formatted: '₹2,80,000.00', balance: '280000.00', balance_formatted: '₹2,80,000.00', status: 'sent', date: '2026-09-22', due_date: '2026-11-21', tax_id: 'igst18', line_items: [{ item_id: 'i12', quantity: '100', rate: '380.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-064', invoice_number: 'INV-2026-0064', customer_name: 'Tamil Nadu Road Dev Corp', customer_id: 'c17', total: '210000.00', total_formatted: '₹2,10,000.00', balance: '210000.00', balance_formatted: '₹2,10,000.00', status: 'paid', date: '2026-05-10', due_date: '2026-07-09', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '50', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-065', invoice_number: 'INV-2026-0065', customer_name: 'Telangana R&B Dept', customer_id: 'c18', total: '180000.00', total_formatted: '₹1,80,000.00', balance: '180000.00', balance_formatted: '₹1,80,000.00', status: 'sent', date: '2026-10-18', due_date: '2026-12-17', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '25', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-066', invoice_number: 'INV-2026-0066', customer_name: 'West Bengal Highway Dept', customer_id: 'c19', total: '140000.00', total_formatted: '₹1,40,000.00', balance: '140000.00', balance_formatted: '₹1,40,000.00', status: 'sent', date: '2026-09-22', due_date: '2026-11-21', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '25', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-067', invoice_number: 'INV-2026-0067', customer_name: 'Odisha Works Dept', customer_id: 'c20', total: '90000.00', total_formatted: '₹90,000.00', balance: '90000.00', balance_formatted: '₹90,000.00', status: 'overdue', date: '2026-07-28', due_date: '2026-08-27', tax_id: 'igst12', line_items: [{ item_id: 'i3', quantity: '50', rate: '1100.00', tax_id: 'igst12' }] },
    { invoice_id: 'inv-068', invoice_number: 'INV-2026-0068', customer_name: 'Assam PWD', customer_id: 'c21', total: '70000.00', total_formatted: '₹70,000.00', balance: '70000.00', balance_formatted: '₹70,000.00', status: 'sent', date: '2026-10-22', due_date: '2026-12-21', tax_id: 'igst12', line_items: [{ item_id: 'i4', quantity: '35', rate: '1200.00', tax_id: 'igst12' }] },
    { invoice_id: 'inv-069', invoice_number: 'INV-2026-0069', customer_name: 'Kerala PWD', customer_id: 'c22', total: '110000.00', total_formatted: '₹1,10,000.00', balance: '110000.00', balance_formatted: '₹1,10,000.00', status: 'sent', date: '2026-09-08', due_date: '2026-11-07', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '25', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-070', invoice_number: 'INV-2026-0070', customer_name: 'Punjab Mandi Board', customer_id: 'c23', total: '80000.00', total_formatted: '₹80,000.00', balance: '80000.00', balance_formatted: '₹80,000.00', status: 'sent', date: '2026-09-18', due_date: '2026-10-18', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '20', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-071', invoice_number: 'INV-2026-0071', customer_name: 'Haryana PWD', customer_id: 'c24', total: '130000.00', total_formatted: '₹1,30,000.00', balance: '130000.00', balance_formatted: '₹1,30,000.00', status: 'overdue', date: '2026-08-28', due_date: '2026-09-27', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '30', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-072', invoice_number: 'INV-2026-0072', customer_name: 'Delhi PWD', customer_id: 'c25', total: '240000.00', total_formatted: '₹2,40,000.00', balance: '240000.00', balance_formatted: '₹2,40,000.00', status: 'sent', date: '2026-10-12', due_date: '2026-12-11', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '50', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-073', invoice_number: 'INV-2026-0073', customer_name: 'Apex Infra', customer_id: 'c2', total: '6000.00', total_formatted: '₹6,000.00', balance: '6000.00', balance_formatted: '₹6,000.00', status: 'draft', date: '2026-10-28', due_date: '2026-11-27', tax_id: 'gst18', line_items: [{ item_id: 'i1', quantity: '3', rate: '950.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-074', invoice_number: 'INV-2026-0074', customer_name: 'Narmada Projects', customer_id: 'c3', total: '4000.00', total_formatted: '₹4,000.00', balance: '4000.00', balance_formatted: '₹4,000.00', status: 'draft', date: '2026-10-30', due_date: '2026-11-29', tax_id: 'gst18', line_items: [{ item_id: 'i3', quantity: '4', rate: '1100.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-075', invoice_number: 'INV-2026-0075', customer_name: 'Vindhya Construction', customer_id: 'c4', total: '22000.00', total_formatted: '₹22,000.00', balance: '22000.00', balance_formatted: '₹22,000.00', status: 'sent', date: '2026-09-29', due_date: '2026-10-29', tax_id: 'gst18', line_items: [{ item_id: 'i8', quantity: '4', rate: '56000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-076', invoice_number: 'INV-2026-0076', customer_name: 'Satpura Builders', customer_id: 'c5', total: '11000.00', total_formatted: '₹11,000.00', balance: '11000.00', balance_formatted: '₹11,000.00', status: 'overdue', date: '2026-08-20', due_date: '2026-09-19', tax_id: 'gst18', line_items: [{ item_id: 'i9', quantity: '10', rate: '55000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-077', invoice_number: 'INV-2026-0077', customer_name: 'Mahakoshal Enterprises', customer_id: 'c6', total: '32000.00', total_formatted: '₹32,000.00', balance: '32000.00', balance_formatted: '₹32,000.00', status: 'sent', date: '2026-10-14', due_date: '2026-11-13', tax_id: 'gst18', line_items: [{ item_id: 'i10', quantity: '5', rate: '54000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-078', invoice_number: 'INV-2026-0078', customer_name: 'Bundelkhand Infra', customer_id: 'c7', total: '18000.00', total_formatted: '₹18,000.00', balance: '18000.00', balance_formatted: '₹18,000.00', status: 'paid', date: '2026-07-30', due_date: '2026-08-29', tax_id: 'gst18', line_items: [{ item_id: 'i7', quantity: '5', rate: '57000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-079', invoice_number: 'INV-2026-0079', customer_name: 'Malwa Construction Co', customer_id: 'c8', total: '25000.00', total_formatted: '₹25,000.00', balance: '25000.00', balance_formatted: '₹25,000.00', status: 'sent', date: '2026-06-28', due_date: '2026-07-28', tax_id: 'gst18', line_items: [{ item_id: 'i12', quantity: '25', rate: '380.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-080', invoice_number: 'INV-2026-0080', customer_name: 'Nimar Projects Ltd', customer_id: 'c9', total: '7500.00', total_formatted: '₹7,500.00', balance: '7500.00', balance_formatted: '₹7,500.00', status: 'overdue', date: '2026-08-24', due_date: '2026-09-23', tax_id: 'gst12', line_items: [{ item_id: 'i2', quantity: '4', rate: '1250.00', tax_id: 'gst12' }] },
    { invoice_id: 'inv-081', invoice_number: 'INV-2026-0081', customer_name: 'Chambal Builders', customer_id: 'c10', total: '28000.00', total_formatted: '₹28,000.00', balance: '28000.00', balance_formatted: '₹28,000.00', status: 'sent', date: '2026-09-11', due_date: '2026-10-11', tax_id: 'gst18', line_items: [{ item_id: 'i9', quantity: '12', rate: '55000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-082', invoice_number: 'INV-2026-0082', customer_name: 'Maharashtra State Road Dev Corp', customer_id: 'c11', total: '60000.00', total_formatted: '₹60,000.00', balance: '60000.00', balance_formatted: '₹60,000.00', status: 'sent', date: '2026-10-20', due_date: '2026-12-19', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '12', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-083', invoice_number: 'INV-2026-0083', customer_name: 'Gujarat Urban Dev Company', customer_id: 'c12', total: '90000.00', total_formatted: '₹90,000.00', balance: '90000.00', balance_formatted: '₹90,000.00', status: 'draft', date: '2026-10-30', due_date: '2026-12-29', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '12', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-084', invoice_number: 'INV-2026-0084', customer_name: 'Rajasthan State Highway Auth', customer_id: 'c13', total: '150000.00', total_formatted: '₹1,50,000.00', balance: '150000.00', balance_formatted: '₹1,50,000.00', status: 'sent', date: '2026-09-14', due_date: '2026-11-13', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '37', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-085', invoice_number: 'INV-2026-0085', customer_name: 'UP Expressways Industrial Dev', customer_id: 'c14', total: '110000.00', total_formatted: '₹1,10,000.00', balance: '110000.00', balance_formatted: '₹1,10,000.00', status: 'overdue', date: '2026-07-24', due_date: '2026-08-23', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '25', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-086', invoice_number: 'INV-2026-0086', customer_name: 'Bihar Road Construction Dept', customer_id: 'c15', total: '80000.00', total_formatted: '₹80,000.00', balance: '80000.00', balance_formatted: '₹80,000.00', status: 'sent', date: '2026-08-08', due_date: '2026-10-07', tax_id: 'igst18', line_items: [{ item_id: 'i11', quantity: '12', rate: '53500.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-087', invoice_number: 'INV-2026-0087', customer_name: 'Karnataka PWD', customer_id: 'c16', total: '140000.00', total_formatted: '₹1,40,000.00', balance: '140000.00', balance_formatted: '₹1,40,000.00', status: 'sent', date: '2026-09-24', due_date: '2026-11-23', tax_id: 'igst18', line_items: [{ item_id: 'i12', quantity: '50', rate: '380.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-088', invoice_number: 'INV-2026-0088', customer_name: 'Tamil Nadu Road Dev Corp', customer_id: 'c17', total: '105000.00', total_formatted: '₹1,05,000.00', balance: '105000.00', balance_formatted: '₹1,05,000.00', status: 'paid', date: '2026-05-20', due_date: '2026-07-19', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '25', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-089', invoice_number: 'INV-2026-0089', customer_name: 'Telangana R&B Dept', customer_id: 'c18', total: '90000.00', total_formatted: '₹90,000.00', balance: '90000.00', balance_formatted: '₹90,000.00', status: 'sent', date: '2026-10-22', due_date: '2026-12-21', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '12', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-090', invoice_number: 'INV-2026-0090', customer_name: 'West Bengal Highway Dept', customer_id: 'c19', total: '70000.00', total_formatted: '₹70,000.00', balance: '70000.00', balance_formatted: '₹70,000.00', status: 'sent', date: '2026-09-24', due_date: '2026-11-23', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '12', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-091', invoice_number: 'INV-2026-0091', customer_name: 'Odisha Works Dept', customer_id: 'c20', total: '45000.00', total_formatted: '₹45,000.00', balance: '45000.00', balance_formatted: '₹45,000.00', status: 'overdue', date: '2026-08-01', due_date: '2026-08-31', tax_id: 'igst12', line_items: [{ item_id: 'i3', quantity: '25', rate: '1100.00', tax_id: 'igst12' }] },
    { invoice_id: 'inv-092', invoice_number: 'INV-2026-0092', customer_name: 'Assam PWD', customer_id: 'c21', total: '35000.00', total_formatted: '₹35,000.00', balance: '35000.00', balance_formatted: '₹35,000.00', status: 'sent', date: '2026-10-24', due_date: '2026-12-23', tax_id: 'igst12', line_items: [{ item_id: 'i4', quantity: '17', rate: '1200.00', tax_id: 'igst12' }] },
    { invoice_id: 'inv-093', invoice_number: 'INV-2026-0093', customer_name: 'Kerala PWD', customer_id: 'c22', total: '55000.00', total_formatted: '₹55,000.00', balance: '55000.00', balance_formatted: '₹55,000.00', status: 'sent', date: '2026-09-10', due_date: '2026-11-09', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '12', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-094', invoice_number: 'INV-2026-0094', customer_name: 'Punjab Mandi Board', customer_id: 'c23', total: '40000.00', total_formatted: '₹40,000.00', balance: '40000.00', balance_formatted: '₹40,000.00', status: 'sent', date: '2026-09-20', due_date: '2026-10-20', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '10', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-095', invoice_number: 'INV-2026-0095', customer_name: 'Haryana PWD', customer_id: 'c24', total: '65000.00', total_formatted: '₹65,000.00', balance: '65000.00', balance_formatted: '₹65,000.00', status: 'overdue', date: '2026-08-30', due_date: '2026-09-29', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '15', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-096', invoice_number: 'INV-2026-0096', customer_name: 'Delhi PWD', customer_id: 'c25', total: '120000.00', total_formatted: '₹1,20,000.00', balance: '120000.00', balance_formatted: '₹1,20,000.00', status: 'sent', date: '2026-10-14', due_date: '2026-12-13', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '25', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-097', invoice_number: 'INV-2026-0097', customer_name: 'Apex Infra', customer_id: 'c2', total: '3000.00', total_formatted: '₹3,000.00', balance: '3000.00', balance_formatted: '₹3,000.00', status: 'draft', date: '2026-11-01', due_date: '2026-12-01', tax_id: 'gst18', line_items: [{ item_id: 'i1', quantity: '2', rate: '950.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-098', invoice_number: 'INV-2026-0098', customer_name: 'Narmada Projects', customer_id: 'c3', total: '2000.00', total_formatted: '₹2,000.00', balance: '2000.00', balance_formatted: '₹2,000.00', status: 'draft', date: '2026-11-03', due_date: '2026-12-03', tax_id: 'gst18', line_items: [{ item_id: 'i3', quantity: '2', rate: '1100.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-099', invoice_number: 'INV-2026-0099', customer_name: 'Vindhya Construction', customer_id: 'c4', total: '11000.00', total_formatted: '₹11,000.00', balance: '11000.00', balance_formatted: '₹11,000.00', status: 'sent', date: '2026-10-01', due_date: '2026-10-31', tax_id: 'gst18', line_items: [{ item_id: 'i8', quantity: '2', rate: '56000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-100', invoice_number: 'INV-2026-0100', customer_name: 'Satpura Builders', customer_id: 'c5', total: '5500.00', total_formatted: '₹5,500.00', balance: '5500.00', balance_formatted: '₹5,500.00', status: 'overdue', date: '2026-08-22', due_date: '2026-09-21', tax_id: 'gst18', line_items: [{ item_id: 'i9', quantity: '5', rate: '55000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-101', invoice_number: 'INV-2026-0101', customer_name: 'Mahakoshal Enterprises', customer_id: 'c6', total: '16000.00', total_formatted: '₹16,000.00', balance: '16000.00', balance_formatted: '₹16,000.00', status: 'sent', date: '2026-10-16', due_date: '2026-11-15', tax_id: 'gst18', line_items: [{ item_id: 'i10', quantity: '3', rate: '54000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-102', invoice_number: 'INV-2026-0102', customer_name: 'Bundelkhand Infra', customer_id: 'c7', total: '9000.00', total_formatted: '₹9,000.00', balance: '9000.00', balance_formatted: '₹9,000.00', status: 'paid', date: '2026-08-01', due_date: '2026-08-31', tax_id: 'gst18', line_items: [{ item_id: 'i7', quantity: '2', rate: '57000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-103', invoice_number: 'INV-2026-0103', customer_name: 'Malwa Construction Co', customer_id: 'c8', total: '12500.00', total_formatted: '₹12,500.00', balance: '12500.00', balance_formatted: '₹12,500.00', status: 'sent', date: '2026-07-01', due_date: '2026-08-01', tax_id: 'gst18', line_items: [{ item_id: 'i12', quantity: '12', rate: '380.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-104', invoice_number: 'INV-2026-0104', customer_name: 'Nimar Projects Ltd', customer_id: 'c9', total: '3800.00', total_formatted: '₹3,800.00', balance: '3800.00', balance_formatted: '₹3,800.00', status: 'overdue', date: '2026-08-26', due_date: '2026-09-25', tax_id: 'gst12', line_items: [{ item_id: 'i2', quantity: '2', rate: '1250.00', tax_id: 'gst12' }] },
    { invoice_id: 'inv-105', invoice_number: 'INV-2026-0105', customer_name: 'Chambal Builders', customer_id: 'c10', total: '14000.00', total_formatted: '₹14,000.00', balance: '14000.00', balance_formatted: '₹14,000.00', status: 'sent', date: '2026-09-13', due_date: '2026-10-13', tax_id: 'gst18', line_items: [{ item_id: 'i9', quantity: '6', rate: '55000.00', tax_id: 'gst18' }] },
    { invoice_id: 'inv-106', invoice_number: 'INV-2026-0106', customer_name: 'Maharashtra State Road Dev Corp', customer_id: 'c11', total: '30000.00', total_formatted: '₹30,000.00', balance: '30000.00', balance_formatted: '₹30,000.00', status: 'sent', date: '2026-10-22', due_date: '2026-12-21', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '6', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-107', invoice_number: 'INV-2026-0107', customer_name: 'Gujarat Urban Dev Company', customer_id: 'c12', total: '45000.00', total_formatted: '₹45,000.00', balance: '45000.00', balance_formatted: '₹45,000.00', status: 'draft', date: '2026-11-01', due_date: '2026-12-31', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '6', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-108', invoice_number: 'INV-2026-0108', customer_name: 'Rajasthan State Highway Auth', customer_id: 'c13', total: '75000.00', total_formatted: '₹75,000.00', balance: '75000.00', balance_formatted: '₹75,000.00', status: 'sent', date: '2026-09-16', due_date: '2026-11-15', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '18', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-090', invoice_number: 'INV-2026-0109', customer_name: 'UP Expressways Industrial Dev', customer_id: 'c14', total: '55000.00', total_formatted: '₹55,000.00', balance: '55000.00', balance_formatted: '₹55,000.00', status: 'overdue', date: '2026-07-26', due_date: '2026-08-25', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '12', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-111', invoice_number: 'INV-2026-0110', customer_name: 'Bihar Road Construction Dept', customer_id: 'c15', total: '40000.00', total_formatted: '₹40,000.00', balance: '40000.00', balance_formatted: '₹40,000.00', status: 'sent', date: '2026-08-11', due_date: '2026-10-10', tax_id: 'igst18', line_items: [{ item_id: 'i11', quantity: '6', rate: '53500.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-112', invoice_number: 'INV-2026-0111', customer_name: 'Karnataka PWD', customer_id: 'c16', total: '70000.00', total_formatted: '₹70,000.00', balance: '70000.00', balance_formatted: '₹70,000.00', status: 'sent', date: '2026-09-26', due_date: '2026-11-25', tax_id: 'igst18', line_items: [{ item_id: 'i12', quantity: '25', rate: '380.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-113', invoice_number: 'INV-2026-0112', customer_name: 'Tamil Nadu Road Dev Corp', customer_id: 'c17', total: '52000.00', total_formatted: '₹52,000.00', balance: '52000.00', balance_formatted: '₹52,000.00', status: 'paid', date: '2026-05-25', due_date: '2026-07-24', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '12', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-114', invoice_number: 'INV-2026-0113', customer_name: 'Telangana R&B Dept', customer_id: 'c18', total: '45000.00', total_formatted: '₹45,000.00', balance: '45000.00', balance_formatted: '₹45,000.00', status: 'sent', date: '2026-10-24', due_date: '2026-12-23', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '6', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-115', invoice_number: 'INV-2026-0114', customer_name: 'West Bengal Highway Dept', customer_id: 'c19', total: '35000.00', total_formatted: '₹35,000.00', balance: '35000.00', balance_formatted: '₹35,000.00', status: 'sent', date: '2026-09-26', due_date: '2026-11-25', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '6', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-116', invoice_number: 'INV-2026-0115', customer_name: 'Odisha Works Dept', customer_id: 'c20', total: '22500.00', total_formatted: '₹22,500.00', balance: '22500.00', balance_formatted: '₹22,500.00', status: 'overdue', date: '2026-08-04', due_date: '2026-09-03', tax_id: 'igst12', line_items: [{ item_id: 'i3', quantity: '12', rate: '1100.00', tax_id: 'igst12' }] },
    { invoice_id: 'inv-117', invoice_number: 'INV-2026-0116', customer_name: 'Assam PWD', customer_id: 'c21', total: '17500.00', total_formatted: '₹17,500.00', balance: '17500.00', balance_formatted: '₹17,500.00', status: 'sent', date: '2026-10-26', due_date: '2026-12-25', tax_id: 'igst12', line_items: [{ item_id: 'i4', quantity: '8', rate: '1200.00', tax_id: 'igst12' }] },
    { invoice_id: 'inv-118', invoice_number: 'INV-2026-0117', customer_name: 'Kerala PWD', customer_id: 'c22', total: '27500.00', total_formatted: '₹27,500.00', balance: '27500.00', balance_formatted: '₹27,500.00', status: 'sent', date: '2026-09-12', due_date: '2026-11-11', tax_id: 'igst18', line_items: [{ item_id: 'i8', quantity: '3', rate: '56000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-119', invoice_number: 'INV-2026-0118', customer_name: 'Punjab Mandi Board', customer_id: 'c23', total: '20000.00', total_formatted: '₹20,000.00', balance: '20000.00', balance_formatted: '₹20,000.00', status: 'sent', date: '2026-09-22', due_date: '2026-10-22', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '5', rate: '54000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-120', invoice_number: 'INV-2026-0119', customer_name: 'Haryana PWD', customer_id: 'c24', total: '32500.00', total_formatted: '₹32,500.00', balance: '32500.00', balance_formatted: '₹32,500.00', status: 'overdue', date: '2026-09-01', due_date: '2026-10-01', tax_id: 'igst18', line_items: [{ item_id: 'i9', quantity: '7', rate: '55000.00', tax_id: 'igst18' }] },
    { invoice_id: 'inv-120', invoice_number: 'INV-2026-0120', customer_name: 'Delhi PWD', customer_id: 'c25', total: '60000.00', total_formatted: '₹60,000.00', balance: '60000.00', balance_formatted: '₹60,000.00', status: 'sent', date: '2026-10-16', due_date: '2026-12-15', tax_id: 'igst18', line_items: [{ item_id: 'i10', quantity: '12', rate: '54000.00', tax_id: 'igst18' }] }
  ],
  estimates: [],
  salesorders: [],
  deliverychallans: [],
  creditnotes: [],
  customerpayments: [],
  purchaseorders: [],
  bills: [],
  vendorcredits: [],
  vendorpayments: [],
  expenses: [],
  journals: [],
  bankaccounts: [],
  banktransactions: [],
  sourcing_settings: [
    {
      setting_id: 'default',
      approvalThresholdInr: 100000,
      defaultDeliveryCity: 'Bhopal',
      updatedAt: '2026-10-01T00:00:00.000Z',
    },
  ],
  sourcing_suppliers: [
    {
      supplier_id: 'ss-1',
      supplierName: 'Vindhya Steel & Rebar Distributors (Practice)',
      city: 'Mandideep',
      state: 'Madhya Pradesh',
      country: 'India',
      isIndia: true,
      marketplace: 'IndiaMART Verified',
      verified: true,
      verificationStatus: 'Verified',
      gstin: '23AAACV1234K1Z2',
      contactPhone: '+91-98260-11223',
      contactEmail: 'sales@vindhyasteel-practice.example',
      sourceUrl: 'https://dir.indiamart.com/search.mp?ss=Fe500D+TMT+Steel+Bars',
      specialties: ['TMT Steel Bars', 'Structural Steel', 'Plates'],
      scorecard: {
        priceCompetitiveness: 88,
        productQuality: 91,
        responseTime: 86,
        deliveryReliability: 90,
        complaintHistory: 94,
        repeatOrderExperience: 92,
      },
      dataOrigin: 'practice',
    },
    {
      supplier_id: 'ss-2',
      supplierName: 'Malwa Infra Cement Depot (Practice)',
      city: 'Indore',
      state: 'Madhya Pradesh',
      country: 'India',
      isIndia: true,
      marketplace: 'Justdial / JD Mart',
      verified: true,
      verificationStatus: 'Verified',
      gstin: '23AABCM9876B1Z9',
      contactPhone: '+91-98262-44556',
      contactEmail: 'dispatch@malwacement-practice.example',
      sourceUrl: 'https://www.justdial.com/Indore/search?q=OPC+53+Cement',
      specialties: ['OPC 53 Cement', 'PPC Cement', 'Fly Ash'],
      scorecard: {
        priceCompetitiveness: 84,
        productQuality: 89,
        responseTime: 82,
        deliveryReliability: 87,
        complaintHistory: 90,
        repeatOrderExperience: 88,
      },
      dataOrigin: 'practice',
    },
    {
      supplier_id: 'ss-3',
      supplierName: 'Narmada Bitumen & Chemicals (Practice)',
      city: 'Bhopal',
      state: 'Madhya Pradesh',
      country: 'India',
      isIndia: true,
      marketplace: 'TradeIndia',
      verified: false,
      verificationStatus: 'Pending Verification',
      gstin: '',
      contactPhone: '+91-755-2488990',
      contactEmail: 'quotes@narmadabitumen-practice.example',
      sourceUrl: 'https://www.tradeindia.com/search.html?keyword=Bitumen+VG30',
      specialties: ['Bitumen VG-30', 'Superplasticizer', 'Geotextile'],
      scorecard: {
        priceCompetitiveness: 79,
        productQuality: 76,
        responseTime: 72,
        deliveryReliability: 74,
        complaintHistory: 80,
        repeatOrderExperience: 75,
      },
      dataOrigin: 'practice',
    },
  ],
  sourcing_memory: [
    {
      memory_id: 'mem-1',
      itemName: 'TMT Steel 16mm Fe500D',
      normalizedKey: 'tmt steel 16mm fe500d',
      brand: 'Jindal / SAIL Equivalent',
      specification: 'IS 1786 Fe500D, 12m standard length',
      preferredSupplier: 'Vindhya Steel & Rebar Distributors (Practice)',
      preferredSupplierId: 'ss-1',
      lastPriceInr: 55200,
      lastPriceFormatted: '₹55,200.00',
      unit: 'MT',
      deliveryCity: 'Bhopal',
      orderCount: 4,
      lastOrderedAt: '2026-09-18',
      priceStatus: 'Confirmed',
      dataOrigin: 'practice',
    },
    {
      memory_id: 'mem-2',
      itemName: 'OPC 53 Grade Cement',
      normalizedKey: 'opc 53 grade cement',
      brand: 'UltraTech / ACC',
      specification: 'IS 12269 50 Kg HDPE Bags',
      preferredSupplier: 'Malwa Infra Cement Depot (Practice)',
      preferredSupplierId: 'ss-2',
      lastPriceInr: 372,
      lastPriceFormatted: '₹372.00',
      unit: 'Bag',
      deliveryCity: 'Indore',
      orderCount: 7,
      lastOrderedAt: '2026-10-04',
      priceStatus: 'Confirmed',
      dataOrigin: 'practice',
    },
  ],
  sourcing_enquiries: [
    {
      enquiry_id: 'ENQ-2026-0001',
      date: '2026-10-12',
      requestedBy: 'Site Procurement (Bhopal)',
      itemName: 'TMT Steel 16mm Fe500D',
      brand: 'Jindal Panther / Equivalent',
      model: 'Fe500D-16mm',
      specification: 'IS 1786 Fe500D ductile bars, test certificate mandatory',
      quantity: 25,
      unit: 'MT',
      budget: 1450000,
      deliveryCity: 'Bhopal',
      deliveryDate: '2026-10-25',
      status: 'Quotation Received',
      selectedSupplier: 'Vindhya Steel & Rebar Distributors (Practice)',
      bestQuotedPrice: 1711860,
      bestQuotedPriceFormatted: '₹17,11,860.00',
      requiresApproval: true,
      approvalStatus: 'pending_approval',
      followUpDate: '2026-10-20',
      notes: 'Practice record: compare ex-works + Mandideep FOR freight before Owner approval.',
      dataOrigin: 'practice',
      shortlist: [
        {
          supplierId: 'ss-1',
          supplierName: 'Vindhya Steel & Rebar Distributors (Practice)',
          city: 'Mandideep',
          state: 'Madhya Pradesh',
          country: 'India',
          contactPhone: '+91-98260-11223',
          contactEmail: 'sales@vindhyasteel-practice.example',
          sourceUrl: 'https://dir.indiamart.com/search.mp?ss=Fe500D+TMT+Steel+Bars',
          priceStatus: 'Estimated',
          numericPrice: 55200,
        },
      ],
      quotations: [
        {
          quoteId: 'qt-101',
          supplierName: 'Vindhya Steel & Rebar Distributors (Practice)',
          itemPrice: 55200,
          quantity: 25,
          discount: 0,
          gstPercent: 18,
          freight: 42000,
          packing: 0,
          insurance: 3400,
          customsDuty: 0,
          totalLandedCost: 1673800,
          perUnitLandedCost: 66952,
          deliveryTime: '3 days',
          paymentTerms: '50% advance, 50% on weighbridge slip',
          warranty: 'MTC IS 1786 included',
          priceStatus: 'Estimated',
          recordedAt: '2026-10-13T10:30:00.000Z',
        },
        {
          quoteId: 'qt-102',
          supplierName: 'Raipur Rebar Rolling Mills (Practice)',
          itemPrice: 54400,
          quantity: 25,
          discount: 0,
          gstPercent: 18,
          freight: 95000,
          packing: 5000,
          insurance: 4200,
          customsDuty: 0,
          totalLandedCost: 1709000,
          perUnitLandedCost: 68360,
          deliveryTime: '6 days',
          paymentTerms: '100% against proforma',
          warranty: 'Mill test certificate',
          priceStatus: 'Estimated',
          recordedAt: '2026-10-13T14:15:00.000Z',
        },
      ],
      communications: [
        {
          commId: 'comm-1',
          channel: 'Email',
          direction: 'outbound',
          recipient: 'sales@vindhyasteel-practice.example',
          approvedBy: 'Owner',
          timestamp: '2026-10-12T11:00:00.000Z',
          summary: 'Sent initial RFQ for 25 MT 16mm Fe500D TMT bars delivered Bhopal.',
        },
      ],
      draftMessage: 'Subject: Purchase Enquiry / RFQ — TMT Steel 16mm Fe500D (25 MT) | Karm Enterprises\n\nPlease quote FOR Bhopal rate with 18% GST, MOQ, freight, and MTC availability.',
      rfqs: [],
    },
    {
      enquiry_id: 'ENQ-2026-0002',
      date: '2026-10-14',
      requestedBy: 'Highway Works Team',
      itemName: 'HDPE Drainage Pipe 160mm',
      brand: 'Supreme / Jain Equivalent',
      model: 'SN8-160',
      specification: 'IS 16098 corrugated double-wall HDPE pipe',
      quantity: 350,
      unit: 'Mtr',
      budget: 140000,
      deliveryCity: 'Jabalpur',
      deliveryDate: '2026-10-28',
      status: 'New',
      selectedSupplier: null,
      bestQuotedPrice: null,
      bestQuotedPriceFormatted: 'Not available',
      requiresApproval: false,
      approvalStatus: 'not_required',
      followUpDate: '2026-10-19',
      notes: 'Practice record: draft awaiting owner confirmation before sending RFQ.',
      dataOrigin: 'practice',
      shortlist: [],
      quotations: [],
      communications: [],
      draftMessage: 'Subject: Purchase Enquiry / RFQ — HDPE Drainage Pipe 160mm (350 Mtr) | Karm Enterprises\n\nPlease confirm unit price, GST %, MOQ, freight to Jabalpur, and delivery lead time.',
      rfqs: [],
    },
  ],
  sourcing_alerts: [
    {
      alert_id: 'alt-1',
      itemName: 'TMT Steel 16mm Fe500D',
      targetPriceInr: 54000,
      deliveryCity: 'Bhopal',
      active: true,
      status: 'triggered',
      triggerReason: 'Estimated landed rate gap detected vs Raipur benchmark; confirm live ex-works price.',
      createdAt: '2026-10-10T09:00:00.000Z',
      lastCheckedAt: '2026-10-14T08:00:00.000Z',
      dataOrigin: 'practice',
    },
  ],
  sourcing_docs: [
    {
      doc_id: 'sdoc-1',
      category: 'Quotation',
      title: 'Practice Sample Quotation — 25 MT 16mm Fe500D TMT',
      supplierName: 'Vindhya Steel & Rebar Distributors (Practice)',
      enquiryId: 'ENQ-2026-0001',
      referenceNumber: 'QT-PRAC-101',
      fileUrl: 'https://dir.indiamart.com/search.mp?ss=Fe500D+TMT+Steel+Bars',
      notes: 'Practice quotation attachment linking to reference listing.',
      uploadedAt: '2026-10-13T10:35:00.000Z',
      dataOrigin: 'practice',
    },
    {
      doc_id: 'sdoc-2',
      category: 'Specification',
      title: 'IS 1786 Fe500D Bend & Tensile Acceptance Spec',
      supplierName: 'BIS Standard Reference',
      enquiryId: 'ENQ-2026-0001',
      referenceNumber: 'IS-1786-2008',
      fileUrl: null,
      notes: 'Require elongation >=16% and MTC batch traceability on delivery.',
      uploadedAt: '2026-10-12T10:00:00.000Z',
      dataOrigin: 'practice',
    },
  ],
  sourcing_searches: [
    {
      search_id: 'srch-1',
      query: 'TMT Steel 16mm Fe500D',
      deliveryCity: 'Bhopal',
      scope: 'both',
      resultCount: 1,
      searchedAt: '2026-10-12T10:45:00.000Z',
      dataOrigin: 'practice',
    },
  ],
  doc_templates: [DEFAULT_DOCUMENT_TEMPLATE_V1],
  doc_series: DEFAULT_NUMBER_SERIES,
  doc_presets: DEFAULT_TC_PRESETS,
  doc_company: [KARM_COMPANY_PROFILE],
  doc_records: REFERENCE_DOCUMENTS,
  doc_audit: [
    {
      id: 'audit-seed-1',
      timestampIst: '05/12/2026 20:00',
      actor: 'Pratham Chouhan',
      action: 'template_initialized',
      targetId: 'karm-default-v1',
      targetNumber: 'v1.0',
      field: 'Default Document Template',
      after: 'KARM-Consolidated-Set.pdf (v1.0) seeded with 6 reference documents',
      reason: 'Initial template registration',
    },
  ],
  flux_command_state: [],
  flux_command_audit: [],
};

const blankState = () => ({ version: 1, records: structuredClone(seed), idempotency: {}, audit: [] });
const fingerprint = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const idKeys = {
  taxes: 'tax_id',
  sourcing_enquiries: 'enquiry_id',
  sourcing_suppliers: 'supplier_id',
  sourcing_alerts: 'alert_id',
  sourcing_memory: 'memory_id',
  sourcing_docs: 'doc_id',
  sourcing_searches: 'search_id',
  sourcing_settings: 'setting_id',
  doc_templates: 'id',
  doc_series: 'id',
  doc_presets: 'id',
  doc_company: 'id',
  doc_records: 'id',
  doc_audit: 'id',
  flux_command_state: 'id',
  flux_command_audit: 'id',
};

export async function createStore(directory, databaseUrl, { seedPracticeData = true } = {}) {
  if (databaseUrl) {
    const { createPostgresStore } = await import('./postgres-store.mjs');
    return createPostgresStore(databaseUrl, seedPracticeData ? seed : {});
  }

  const file = join(directory, 'karm-proxy.json');
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  let state;
  try {
    state = JSON.parse(await readFile(file, 'utf8'));
    if (state.version !== 1 || typeof state.records !== 'object' || typeof state.idempotency !== 'object' || !Array.isArray(state.audit)) {
      throw new Error('Unsupported or invalid practice-store format');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`Could not load practice store: ${error.message}`);
    state = blankState();
  }
  if (seedPracticeData) {
    for (const [key, records] of Object.entries(seed)) {
      if ((key.startsWith('sourcing_') || key.startsWith('doc_')) && state.records[key] === undefined) {
        state.records[key] = structuredClone(records);
      }
    }
  }

  let pendingWrite = Promise.resolve();
  const persist = () => {
    const snapshot = JSON.stringify(state);
    const operation = pendingWrite.then(async () => {
      const temporary = `${file}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, snapshot, { mode: 0o600, flag: 'wx' });
        await rename(temporary, file);
      } catch (error) {
        await unlink(temporary).catch(() => {});
        throw error;
      }
    });
    pendingWrite = operation.catch(() => {});
    return operation;
  };

  return {
    async list(entity, query = {}) {
      const entries = state.records[entity] ?? [];
      const needle = query.search_text?.toLowerCase();
      const filtered = entries.filter((entry) => {
        if (query.contact_type && entry.contact_type !== query.contact_type) return false;
        if (!needle) return true;
        return JSON.stringify(entry).toLowerCase().includes(needle);
      });
      const page = Math.max(1, Number(query.page) || 1);
      const perPage = Math.min(200, Math.max(1, Number(query.per_page) || 200));
      const start = (page - 1) * perPage;
      return { [entity]: filtered.slice(start, start + perPage), page_context: { page, per_page: perPage, has_more_page: start + perPage < filtered.length } };
    },
    async get(entity, id) {
      const idKey = idKeys[entity] ?? `${entity.slice(0, -1)}_id`;
      return (state.records[entity] ?? []).find((entry) => String(entry[idKey] ?? entry.id) === id) ?? null;
    },
    async create(entity, body) {
      const id = randomUUID();
      const idKey = idKeys[entity] ?? `${entity.slice(0, -1)}_id`;
      let record = { ...body, [idKey]: id, status: body.status ?? 'draft' };
      if (entity === 'invoices' && !record.invoice_number) {
        const existing = state.records.invoices ?? [];
        const nums = existing
          .map((e) => {
            const m = String(e.invoice_number ?? '').match(/INV-(\d{4})-(\d{4})/);
            return m ? parseInt(m[2], 10) : 0;
          })
          .filter((n) => n > 0);
        const next = nums.length ? Math.max(...nums) + 1 : 1;
        const year = new Date().getFullYear();
        record.invoice_number = `INV-${year}-${String(next).padStart(4, '0')}`;
      }
      state.records[entity] ??= [];
      state.records[entity].unshift(record);
      await persist();
      return record;
    },
    async update(entity, id, body) {
      const entries = state.records[entity] ?? [];
      const idKey = idKeys[entity] ?? `${entity.slice(0, -1)}_id`;
      const index = entries.findIndex((entry) => String(entry[idKey] ?? entry.id) === id);
      if (index < 0) return null;
      entries[index] = { ...entries[index], ...body, [idKey]: id };
      await persist();
      return entries[index];
    },
    async getIdempotency(key) {
      return state.idempotency[key] ?? null;
    },
    async reserveIdempotency(key, request) {
      if (state.idempotency[key]) return { ...state.idempotency[key], created: false };
      state.idempotency[key] = { fingerprint: fingerprint(request), status: 'pending', response: null };
      await persist();
      return { ...state.idempotency[key], created: true };
    },
    async saveIdempotency(key, request, response) {
      state.idempotency[key] = { fingerprint: fingerprint(request), status: 'complete', response };
      await persist();
    },
    async recordAudit(entry) {
      const now = new Date();
      const timeIst = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(now).replace(', ', 'T') + '+05:30';
      state.audit.unshift({ ...entry, audit_id: randomUUID(), time: now.toISOString(), time_ist: timeIst, device_id: entry.device_id || 'unknown', route: entry.route || 'unknown' });
      state.audit.length = Math.min(state.audit.length, 10000);
      await persist();
    },
    async listAudit(limit = 100) {
      return state.audit.slice(0, Math.min(500, Math.max(1, limit)));
    },
    requestFingerprint: fingerprint
  };
}
